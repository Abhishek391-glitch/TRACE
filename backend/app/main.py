import json
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .config import settings
from .database import get_conn, init_db, json_dumps, rows_to_dicts
from .schemas import (
    ClueQuestionOut,
    ConfirmHandoverRequest,
    DemoLoginRequest,
    FinderDecisionRequest,
    HumanReviewRequest,
    InitiateVerificationRequest,
    InvestigationDetailOut,
    ItemAttributeOut,
    LoginRequest,
    RegisterRequest,
    ReportSummaryOut,
    UpdateInvestigationRequest,
    UpdateProfileRequest,
)
from .security import (
    contains_sensitive_credentials_request,
    create_access_token,
    decode_access_token,
    decrypt_recovery_code,
    encrypt_recovery_code,
    generate_recovery_code,
    hash_password,
    hash_recovery_code,
    sanitize_untrusted_text,
    verify_password,
    verify_recovery_code_hash,
)
from .services.deduction_engine import calculate_deduction_plan
from .services.demo_seed import ensure_demo_users, reset_and_seed_demo
from .services.gemini_service import evaluate_private_verification, extract_item_dna
from .services.orchestrator import (
    AgentAction,
    create_notification,
    handle_clue_submission,
    log_agent_event,
    now_iso,
    resume_waiting_investigations_for_new_report,
    run_investigation_cycle,
    upsert_report_dna_and_embeddings,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    with get_conn() as conn:
        ensure_demo_users(conn)
        cnt = conn.execute("select count(*) as c from reports where is_demo = 1").fetchone()["c"]
    if cnt == 0:
        reset_and_seed_demo()
    yield


app = FastAPI(title="TRACE API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _audit(conn, actor_id: str | None, action: str, resource_type: str, resource_id: str, metadata: dict[str, Any] | None = None) -> None:
    conn.execute(
        """
        insert into audit_logs (id, actor_user_id, action, resource_type, resource_id, metadata_json, created_at)
        values (?, ?, ?, ?, ?, ?, ?)
        """,
        (str(uuid.uuid4()), actor_id, action, resource_type, resource_id, json_dumps(metadata or {}), now_iso()),
    )


def get_current_user(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = decode_access_token(token)
        user_id = payload["sub"]
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    with get_conn() as conn:
        user = conn.execute("select * from profiles where id = ?", (user_id,)).fetchone()
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return dict(user)


def _profile_out(user: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": user["id"],
        "email": user["email"],
        "full_name": user["full_name"],
        "initials": user["initials"],
        "role": user["role"],
        "campus_staff_opted_in": bool(user["campus_staff_opted_in"]),
    }


def _build_report_summary(conn, report_row: dict[str, Any], include_image: bool = True) -> ReportSummaryOut:
    attrs = rows_to_dicts(
        conn.execute(
            "select * from item_attributes where report_id = ? and visibility = 'public'",
            (report_row["id"],),
        ).fetchall()
    )
    img_url = None
    if include_image:
        img = conn.execute(
            "select * from report_images where report_id = ? order by created_at asc limit 1",
            (report_row["id"],),
        ).fetchone()
        if img:
            path_val = img["storage_path"]
            if path_val.startswith("http://") or path_val.startswith("https://"):
                img_url = path_val
            elif img["is_public_safe"]:
                img_url = f"/api/files/{img['id']}"

    return ReportSummaryOut(
        id=report_row["id"],
        case_code=report_row["case_code"],
        report_type=report_row["report_type"],
        title=report_row["title"],
        category=report_row["category"],
        description=report_row["description"],
        location_name=report_row["location_name"],
        campus_zone=report_row["campus_zone"],
        latitude=report_row["latitude"],
        longitude=report_row["longitude"],
        event_time=report_row["event_time"],
        approximate_time_label=report_row["approximate_time_label"],
        status=report_row["status"],
        image_url=img_url,
        created_at=report_row["created_at"],
        is_demo=bool(report_row["is_demo"]),
        staff_assistance_requested=bool(report_row["staff_assistance_requested"]),
        public_dna=[
            ItemAttributeOut(
                id=a["id"],
                attribute_name=a["attribute_name"],
                value=a["value"],
                evidence_source=a["evidence_source"],
                reliability=float(a["reliability"]),
                confirmed_by_user=bool(a["confirmed_by_user"]),
                visibility="public",
            )
            for a in attrs
        ],
    )


def _save_upload(file: UploadFile, is_public_safe: bool = False) -> tuple[str, bytes, str]:
    raw = file.file.read()
    ext = Path(file.filename or "upload.jpg").suffix.lower() or ".jpg"
    if ext not in {".jpg", ".jpeg", ".png", ".webp", ".pdf"}:
        ext = ".jpg"
    sub = "public" if is_public_safe else "private"
    folder = settings.upload_dir / sub
    folder.mkdir(parents=True, exist_ok=True)
    fname = f"{uuid.uuid4()}{ext}"
    dest = folder / fname
    dest.write_bytes(raw)
    return str(dest), raw, file.content_type or "image/jpeg"


@app.get("/api/health")
def health():
    with get_conn() as conn:
        cnt = conn.execute("select count(*) as c from reports where is_demo = 1").fetchone()["c"]
    return {
        "status": "ok",
        "ai_mode": settings.ai_mode,
        "storage_mode": settings.storage_mode,
        "demo_seeded": cnt > 0,
    }


@app.get("/api/files/{image_id}")
def get_image_file(image_id: str, authorization: str | None = Header(default=None)):
    with get_conn() as conn:
        img = conn.execute("select * from report_images where id = ?", (image_id,)).fetchone()
        if not img:
            raise HTTPException(status_code=404, detail="Image not found")
        if not img["is_public_safe"]:
            user = get_current_user(authorization)
            rep = conn.execute("select user_id from reports where id = ?", (img["report_id"],)).fetchone()
            if not rep or (rep["user_id"] != user["id"] and user["role"] != "staff"):
                raise HTTPException(status_code=403, detail="Unauthorized image access")
        path = Path(img["storage_path"])
        if not path.exists():
            raise HTTPException(status_code=404, detail="File missing on disk")
        return FileResponse(path, media_type=img["mime_type"])


# ---------------- AUTH ----------------
@app.post("/api/auth/register")
def register(req: RegisterRequest):
    email = req.email.strip().lower()
    if not email or len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Valid email and password (6+ chars) required")
    parts = [p for p in req.full_name.strip().split() if p]
    initials = "".join(p[0].upper() for p in parts[:2]) or "TR"
    uid = str(uuid.uuid4())
    with get_conn() as conn:
        if conn.execute("select id from profiles where email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="Email already registered")
        conn.execute(
            """
            insert into profiles (id, email, password_hash, full_name, initials, role, campus_staff_opted_in, created_at)
            values (?, ?, ?, ?, ?, 'user', 0, ?)
            """,
            (uid, email, hash_password(req.password), req.full_name.strip() or "TRACE User", initials, now_iso()),
        )
        user = dict(conn.execute("select * from profiles where id = ?", (uid,)).fetchone())
    token = create_access_token(user["id"], user["email"], user["role"])
    return {"token": token, "user": _profile_out(user)}


@app.post("/api/auth/login")
def login(req: LoginRequest):
    email = req.email.strip().lower()
    with get_conn() as conn:
        user = conn.execute("select * from profiles where email = ?", (email,)).fetchone()
        if not user or not verify_password(req.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid email or password")
        user_dict = dict(user)
    token = create_access_token(user_dict["id"], user_dict["email"], user_dict["role"])
    return {"token": token, "user": _profile_out(user_dict)}


@app.post("/api/auth/demo-login")
def demo_login(req: DemoLoginRequest):
    persona_map = {
        "owner": "demo-owner-alex",
        "finder": "demo-finder-maya",
        "staff": "demo-staff-jordan",
    }
    uid = persona_map[req.persona]
    with get_conn() as conn:
        ensure_demo_users(conn)
        user = dict(conn.execute("select * from profiles where id = ?", (uid,)).fetchone())
    token = create_access_token(user["id"], user["email"], user["role"])
    return {"token": token, "user": _profile_out(user)}


@app.get("/api/auth/me")
def get_me(user: dict[str, Any] = Depends(get_current_user)):
    return _profile_out(user)


@app.patch("/api/auth/me")
def update_me(req: UpdateProfileRequest, user: dict[str, Any] = Depends(get_current_user)):
    with get_conn() as conn:
        if req.full_name:
            parts = [p for p in req.full_name.strip().split() if p]
            initials = "".join(p[0].upper() for p in parts[:2]) or user["initials"]
            conn.execute(
                "update profiles set full_name = ?, initials = ? where id = ?",
                (req.full_name.strip(), initials, user["id"]),
            )
        if req.campus_staff_opted_in is not None:
            conn.execute(
                "update profiles set campus_staff_opted_in = ? where id = ?",
                (1 if req.campus_staff_opted_in else 0, user["id"]),
            )
        updated = dict(conn.execute("select * from profiles where id = ?", (user["id"],)).fetchone())
    return _profile_out(updated)


# ---------------- DEMO WORKSPACE ----------------
@app.post("/api/demo/reset")
def demo_reset(user: dict[str, Any] = Depends(get_current_user)):
    res = reset_and_seed_demo()
    return res


@app.post("/api/demo/simulate-matching-found")
def demo_simulate_matching_found(user: dict[str, Any] = Depends(get_current_user)):
    """
    Simulates arrival of a matching Found report for TRC-2019 (Indigo Denim Jacket)
    to demonstrate real Reverse Investigation automatic resumption.
    """
    rep_id = f"demo-rep-fnd-jacket-{uuid.uuid4().hex[:6]}"
    case_code = f"FND-{uuid.uuid4().hex[:4].upper()}"
    now = datetime.now(timezone.utc)

    with get_conn() as conn:
        ensure_demo_users(conn)
        conn.execute(
            """
            insert into reports (
              id, case_code, user_id, report_type, title, category, description,
              location_name, campus_zone, latitude, longitude, event_time,
              approximate_time_label, status, staff_assistance_requested, is_demo, created_at
            ) values (?, ?, 'demo-finder-maya', 'found', 'Indigo Denim Jacket', 'Clothing',
              'Medium dark indigo denim jacket found after afternoon seminar in Arts Building row 4.',
              'Arts Building Lecture Hall', 'Central Campus & Dining', 17.4442, 78.3479, ?, '3:40 PM', 'searching', 0, 1, ?)
            """,
            (rep_id, case_code, (now - timedelta(hours=1)).isoformat(), now_iso()),
        )
        upsert_report_dna_and_embeddings(
            conn,
            report_id=rep_id,
            title="Indigo Denim Jacket",
            category="Clothing",
            description="Medium dark indigo denim jacket found in Arts Building lecture hall row 4.",
            user_overrides={"colour": "Indigo", "material": "denim"},
        )
        conn.execute(
            """
            insert into private_evidence (id, report_id, owner_user_id, evidence_type, prompt_label, secret_value, created_at)
            values (?, ?, 'demo-finder-maya', 'owner_secret', 'Private verification detail', 'Silver geometric pin inside left pocket', ?)
            """,
            (str(uuid.uuid4()), rep_id, now_iso()),
        )
        resumed = resume_waiting_investigations_for_new_report(conn, rep_id)

    target_inv = "demo-inv-trc-2019" if "demo-inv-trc-2019" in resumed else (resumed[0] if resumed else "")
    return {
        "status": "resumed",
        "found_report_id": rep_id,
        "resumed_investigation_id": target_inv,
    }


# ---------------- REPORTS & EXPLORE ----------------
@app.post("/api/reports/analyze-preview")
def analyze_preview(
    title: str = Form(default=""),
    category: str = Form(default=""),
    description: str = Form(default=""),
    image: UploadFile | None = File(default=None),
    user: dict[str, Any] = Depends(get_current_user),
):
    img_bytes = image.file.read() if image else None
    mime = (image.content_type if image else None) or "image/jpeg"
    dna, ai_mode = extract_item_dna(title, category, description, image_bytes=img_bytes, mime_type=mime)
    return {
        "ai_mode": ai_mode,
        "brand": dna.brand,
        "colour": dna.colour,
        "category": dna.category,
        "shape": dna.shape,
        "material": dna.material,
        "distinguishing_characteristics": dna.summary_characteristics,
        "extracted_attributes": [
            {
                "attribute_name": k,
                "value": getattr(dna, k),
                "evidence_source": "gemini_multimodal" if (ai_mode == "gemini_live" and img_bytes) else "local_extractor",
                "reliability": 0.82 if getattr(dna, k) != "unknown" else 0.0,
            }
            for k in ["category", "brand", "colour", "shape", "material", "scratches", "stickers", "attached_accessories"]
        ],
    }


@app.post("/api/reports")
def create_report(
    report_type: str = Form(...),
    title: str = Form(...),
    category: str = Form(...),
    description: str = Form(...),
    brand: str = Form(default="unknown"),
    colour: str = Form(default="unknown"),
    shape: str = Form(default="unknown"),
    material: str = Form(default="unknown"),
    distinguishing_characteristics: str = Form(default=""),
    location_name: str = Form(...),
    campus_zone: str = Form(default="Central Campus & Dining"),
    latitude: float | None = Form(default=None),
    longitude: float | None = Form(default=None),
    event_date: str = Form(...),
    approximate_time_label: str = Form(default=""),
    private_evidence: str = Form(default=""),
    image: UploadFile | None = File(default=None),
    user: dict[str, Any] = Depends(get_current_user),
):
    if report_type not in {"lost", "found"}:
        raise HTTPException(status_code=400, detail="report_type must be 'lost' or 'found'")

    safe_title = sanitize_untrusted_text(title, 180)
    safe_desc = sanitize_untrusted_text(description, 1500)
    if contains_sensitive_credentials_request(private_evidence):
        raise HTTPException(status_code=400, detail="Do not submit passwords, PINs, or payment credentials.")

    rep_id = str(uuid.uuid4())
    prefix = "TRC" if report_type == "lost" else "FND"
    case_code = f"{prefix}-{uuid.uuid4().hex[:4].upper()}"
    is_demo = 1 if user["email"].endswith("@trace.demo") else 0

    try:
        event_dt = datetime.fromisoformat(event_date)
        if event_dt.tzinfo is None:
            event_dt = event_dt.replace(tzinfo=timezone.utc)
    except Exception:
        event_dt = datetime.now(timezone.utc)

    img_bytes: bytes | None = None
    mime = "image/jpeg"
    saved_path: str | None = None
    if image:
        # Original found-item photographs are stored privately by default!
        is_public_safe = False
        saved_path, img_bytes, mime = _save_upload(image, is_public_safe=is_public_safe)

    with get_conn() as conn:
        conn.execute(
            """
            insert into reports (
              id, case_code, user_id, report_type, title, category, description,
              location_name, campus_zone, latitude, longitude, event_time,
              approximate_time_label, status, staff_assistance_requested, is_demo, created_at
            ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'searching', 0, ?, ?)
            """,
            (
                rep_id,
                case_code,
                user["id"],
                report_type,
                safe_title,
                sanitize_untrusted_text(category, 80),
                safe_desc,
                sanitize_untrusted_text(location_name, 160),
                sanitize_untrusted_text(campus_zone, 120),
                latitude,
                longitude,
                event_dt.isoformat(),
                sanitize_untrusted_text(approximate_time_label, 80),
                is_demo,
                now_iso(),
            ),
        )

        if saved_path:
            conn.execute(
                """
                insert into report_images (id, report_id, storage_path, is_public_safe, mime_type, created_at)
                values (?, ?, ?, 0, ?, ?)
                """,
                (str(uuid.uuid4()), rep_id, saved_path, mime, now_iso()),
            )

        overrides = {
            "brand": brand,
            "colour": colour,
            "shape": shape,
            "material": material,
            "distinctive_markings": distinguishing_characteristics,
        }
        upsert_report_dna_and_embeddings(
            conn,
            report_id=rep_id,
            title=safe_title,
            category=category,
            description=f"{safe_desc} {distinguishing_characteristics}".strip(),
            user_overrides=overrides,
            image_bytes=img_bytes,
            mime_type=mime,
        )

        if private_evidence.strip():
            conn.execute(
                """
                insert into private_evidence (id, report_id, owner_user_id, evidence_type, prompt_label, secret_value, created_at)
                values (?, ?, ?, 'owner_secret', 'Private verification detail', ?, ?)
                """,
                (str(uuid.uuid4()), rep_id, user["id"], sanitize_untrusted_text(private_evidence, 600), now_iso()),
            )

        inv_id = str(uuid.uuid4())
        conn.execute(
            """
            insert into investigations (id, case_code, primary_report_id, owner_user_id, status, summary_message, progress_step, progress_subtitle, is_demo, created_at, updated_at)
            values (?, ?, ?, ?, 'searching', 'AI is analyzing your report...', 1, 'Analyzing report details.', ?, ?, ?)
            """,
            (inv_id, case_code, rep_id, user["id"], is_demo, now_iso(), now_iso()),
        )

        run_investigation_cycle(
            conn,
            inv_id,
            trigger_event="REPORT_SUBMITTED",
            idempotency_key=f"{inv_id}:INIT",
            notify_on_match=True,
        )

        # Reverse Investigation: wake up any waiting reports of the opposite type!
        resume_waiting_investigations_for_new_report(conn, rep_id)

        _audit(conn, user["id"], "CREATE_REPORT", "report", rep_id, {"report_type": report_type, "case_code": case_code})

        rep_row = dict(conn.execute("select * from reports where id = ?", (rep_id,)).fetchone())
        inv_row = dict(conn.execute("select * from investigations where id = ?", (inv_id,)).fetchone())
        summary = _build_report_summary(conn, rep_row)

    return {
        "report": summary,
        "investigation_id": inv_id,
        "case_code": case_code,
        "status": inv_row["status"],
    }


@app.get("/api/reports")
def explore_reports(
    q: str = "",
    report_type: str = "",
    category: str = "",
    location: str = "",
    date_range: str = "30d",
    limit: int = 20,
    offset: int = 0,
    include_demo: bool = True,
):
    clauses = ["status != 'recovered'"]
    params: list[Any] = []
    if not include_demo:
        clauses.append("is_demo = 0")
    if report_type in {"lost", "found"}:
        clauses.append("report_type = ?")
        params.append(report_type)
    if category and category != "all":
        clauses.append("lower(category) like ?")
        params.append(f"%{category.lower()}%")
    if location and location != "all":
        clauses.append("(lower(location_name) like ? or lower(campus_zone) like ?)")
        params.extend([f"%{location.lower()}%", f"%{location.lower()}%"])
    if date_range in {"1d", "7d", "30d"}:
        days = int(date_range[:-1])
        cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
        clauses.append("event_time >= ?")
        params.append(cutoff)
    if q.strip():
        terms = [t.strip().lower() for t in q.split() if len(t.strip()) >= 2]
        for t in terms[:5]:
            clauses.append("(lower(title) like ? or lower(description) like ? or lower(location_name) like ?)")
            params.extend([f"%{t}%", f"%{t}%", f"%{t}%"])

    where_sql = " and ".join(clauses)
    with get_conn() as conn:
        total = conn.execute(f"select count(*) as c from reports where {where_sql}", params).fetchone()["c"]
        rows = rows_to_dicts(
            conn.execute(
                f"select * from reports where {where_sql} order by created_at desc limit ? offset ?",
                params + [limit, offset],
            ).fetchall()
        )
        items = [_build_report_summary(conn, r) for r in rows]
    return {"items": items, "total": total}


@app.get("/api/reports/{report_id}")
def get_public_report(report_id: str):
    with get_conn() as conn:
        row = conn.execute("select * from reports where id = ?", (report_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Report not found")
        return _build_report_summary(conn, dict(row))


# ---------------- MY CASES & INVESTIGATIONS ----------------
@app.get("/api/cases")
def get_my_cases(status: str = "all", include_demo: bool = True, user: dict[str, Any] = Depends(get_current_user)):
    with get_conn() as conn:
        sql = """
            select i.*, r.title, r.report_type, r.location_name, r.created_at as rep_created, r.is_demo
            from investigations i
            join reports r on r.id = i.primary_report_id
            where i.owner_user_id = ?
        """
        params: list[Any] = [user["id"]]
        if not include_demo:
            sql += " and i.is_demo = 0"
        all_rows = rows_to_dicts(conn.execute(sql, params).fetchall())

        priority = {"action_required": 0, "verification": 1, "ready_for_recovery": 2, "searching": 3, "recovered": 4}
        all_rows.sort(key=lambda r: (priority.get(r["status"], 9), r["updated_at"]))

        active_cases = sum(1 for r in all_rows if r["status"] != "recovered")
        actions_required = sum(1 for r in all_rows if r["status"] in ("action_required", "verification"))
        recovered_items = sum(1 for r in all_rows if r["status"] == "recovered")

        total_matches = 0
        cases_out: list[dict[str, Any]] = []
        for r in all_rows:
            c_count = conn.execute(
                "select count(*) as c from candidate_matches where investigation_id = ?", (r["id"],)
            ).fetchone()["c"]
            total_matches += c_count

            if status != "all" and r["status"] != status:
                continue

            rep_summary = _build_report_summary(
                conn, dict(conn.execute("select * from reports where id = ?", (r["primary_report_id"],)).fetchone())
            )
            if r["status"] == "ready_for_recovery":
                next_label, next_route = "Collect Your Item", f"/recovery/{r['id']}"
            elif r["status"] == "recovered":
                next_label, next_route = "View Receipt", f"/recovery/{r['id']}/complete"
            elif r["status"] == "searching" and c_count == 0:
                next_label, next_route = "View Investigation", f"/cases/{r['id']}/searching"
            else:
                next_label, next_route = "View Investigation", f"/cases/{r['id']}"

            cases_out.append(
                {
                    "investigation_id": r["id"],
                    "case_code": r["case_code"],
                    "report_id": r["primary_report_id"],
                    "report_type": r["report_type"],
                    "title": r["title"],
                    "location_name": r["location_name"],
                    "reported_date": datetime.fromisoformat(r["rep_created"].replace("Z", "+00:00")).strftime("%b %d, %Y"),
                    "status": r["status"],
                    "latest_update": r["summary_message"],
                    "next_action_label": next_label,
                    "next_action_route": next_route,
                    "candidate_count": c_count,
                    "image_url": rep_summary.image_url,
                    "is_demo": bool(r["is_demo"]),
                }
            )

    return {
        "summary": {
            "active_cases": active_cases,
            "possible_matches": total_matches,
            "actions_required": actions_required,
            "recovered_items": recovered_items,
        },
        "cases": cases_out,
    }


def _serialize_investigation(conn, inv_row: dict[str, Any]) -> InvestigationDetailOut:
    rep_row = dict(conn.execute("select * from reports where id = ?", (inv_row["primary_report_id"],)).fetchone())
    primary_summary = _build_report_summary(conn, rep_row)

    cand_rows = rows_to_dicts(
        conn.execute(
            "select * from candidate_matches where investigation_id = ? order by overall_score desc",
            (inv_row["id"],),
        ).fetchall()
    )

    candidates_out = []
    for c in cand_rows:
        c_rep = dict(conn.execute("select * from reports where id = ?", (c["candidate_report_id"],)).fetchone())
        c_sum = _build_report_summary(conn, c_rep)
        status_text = (
            "Strong possible match"
            if c["status_label"] == "strong"
            else ("Some details don't match" if c["status_label"] == "conflict" else "Needs more information")
        )
        candidates_out.append(
            {
                "id": c["id"],
                "candidate_report": c_sum,
                "overall_score": float(c["overall_score"]),
                "status_label": c["status_label"],
                "status_text": status_text,
                "posterior_weight": float(c["posterior_weight"]),
                "evidence": {
                    "overall_score": float(c["overall_score"]),
                    "visual_score": c["visual_score"],
                    "semantic_score": c["semantic_score"],
                    "attribute_score": c["attribute_score"],
                    "location_score": c["location_score"],
                    "timestamp_score": c["timestamp_score"],
                    "supporting_evidence": json.loads(c["supporting_evidence_json"]),
                    "conflicting_evidence": json.loads(c["conflicting_evidence_json"]),
                    "missing_information": json.loads(c["missing_information_json"]),
                    "assessment": c["assessment"],
                    "recommended_next_action": c["recommended_next_action"],
                    "is_heuristic_note": "Uncalibrated heuristic compatibility score for ranking only; not proof of ownership.",
                },
            }
        )

    q_rows = rows_to_dicts(
        conn.execute(
            "select * from clue_questions where investigation_id = ? order by created_at asc",
            (inv_row["id"],),
        ).fetchall()
    )
    active_q = None
    history_q = []
    asked_count = len(q_rows)
    remaining_q = max(1, inv_row["max_questions"] - asked_count + 1)

    for q in q_rows:
        resp = conn.execute("select answer_text from clue_responses where question_id = ?", (q["id"],)).fetchone()
        q_out = ClueQuestionOut(
            id=q["id"],
            attribute_key=q["attribute_key"],
            question_text=q["question_text"],
            why_asking=q["why_asking"],
            information_gain=float(q["information_gain"]),
            entropy_before=float(q["entropy_before"]),
            expected_entropy_after=float(q["expected_entropy_after"]),
            remaining_questions=remaining_q,
            answered=bool(q["answered"]),
            answer_text=resp["answer_text"] if resp else None,
        )
        if not q["answered"]:
            active_q = q_out
        else:
            history_q.append(q_out)

    events = rows_to_dicts(
        conn.execute(
            "select * from agent_events where investigation_id = ? order by created_at asc",
            (inv_row["id"],),
        ).fetchall()
    )

    # Recompute current deduction metrics live for Advanced Workspace transparency
    primary_attrs = {
        a["attribute_name"]: a
        for a in rows_to_dicts(
            conn.execute(
                "select * from item_attributes where report_id = ? and visibility = 'public'",
                (rep_row["id"],),
            ).fetchall()
        )
    }
    cand_attrs_map = {
        c["candidate_report_id"]: {
            a["attribute_name"]: a
            for a in rows_to_dicts(
                conn.execute(
                    "select * from item_attributes where report_id = ? and visibility = 'public'",
                    (c["candidate_report_id"],),
                ).fetchall()
            )
        }
        for c in cand_rows
    }
    deduction = calculate_deduction_plan(
        candidates=cand_rows,
        candidate_attrs_map=cand_attrs_map,
        primary_attrs=primary_attrs,
        already_asked_keys={q["attribute_key"] for q in q_rows},
        questions_asked_count=sum(1 for q in q_rows if q["answered"]),
    )

    # Build Graph Nodes & Edges strictly from persisted evidence
    nodes = [
        {
            "id": rep_row["id"],
            "node_type": "lost_item",
            "label": f"{inv_row['case_code']} ({rep_row['report_type'].title()})",
            "sublabel": rep_row["title"],
        }
    ]
    for c in candidates_out:
        cr = c["candidate_report"]
        nodes.append(
            {
                "id": cr.id,
                "node_type": "candidate",
                "label": f"{cr.case_code} ({round(c['overall_score'] * 100)}%)",
                "sublabel": f"{cr.location_name.split(' ')[0]} · {c['status_text']}",
                "score": c["overall_score"],
                "status": c["status_label"],
            }
        )
    if active_q:
        nodes.append(
            {
                "id": f"clue:{active_q.attribute_key}",
                "node_type": "missing_clue",
                "label": "Missing Clue",
                "sublabel": active_q.attribute_key.replace("_", " ").title(),
            }
        )

    edges = [
        {
            "id": e["id"],
            "source": e["source_node"],
            "target": e["target_node"],
            "relation": e["relation"],
            "label": e["label"],
        }
        for e in rows_to_dicts(
            conn.execute("select * from evidence_relationships where investigation_id = ?", (inv_row["id"],)).fetchall()
        )
    ]

    conflicts_count = sum(len(c["evidence"]["conflicting_evidence"]) for c in candidates_out)
    agent_assessments = {
        "identity": f"Extracted {sum(1 for a in primary_summary.public_dna if a.value != 'unknown')} known Item DNA attributes; unknown fields kept unknown.",
        "detective": f"Retrieved and scored {len(candidates_out)} compatible candidate(s) across visual, semantic, DNA, location, and time modalities.",
        "skeptic": (
            f"Identified {conflicts_count} conflicting attribute/chronology detail(s) reducing lookalike scores."
            if conflicts_count > 0
            else "No confirmed attribute contradictions detected on the leading candidate."
        ),
        "clue_discovery": (
            f"Selected '{active_q.attribute_key.replace('_', ' ')}' (IG={active_q.information_gain:.3f} bits) to minimize candidate entropy."
            if active_q
            else "No further public clue questions needed; ready for verification or monitoring."
        ),
        "verification": "Double-blind Private Ownership Check protects secret details from both claimant and unauthorized viewers.",
    }

    return InvestigationDetailOut(
        id=inv_row["id"],
        case_code=inv_row["case_code"],
        status=inv_row["status"],
        progress_step=int(inv_row["progress_step"]),
        progress_subtitle=inv_row["progress_subtitle"],
        summary_message=inv_row["summary_message"],
        report=primary_summary,
        candidates=candidates_out,
        active_question=active_q,
        question_history=history_q,
        activity=[
            {
                "id": ev["id"],
                "agent_name": ev["agent_name"],
                "action": ev["action"],
                "summary": ev["summary"],
                "details": json.loads(ev["details_json"]),
                "created_at": ev["created_at"],
            }
            for ev in events
        ],
        graph={"nodes": nodes, "edges": edges},
        deduction_metrics={
            "entropy_bits": deduction["entropy_bits"],
            "unknown_hypothesis_weight": deduction["unknown_hypothesis_weight"],
            "questions_asked": sum(1 for q in q_rows if q["answered"]),
            "max_questions": inv_row["max_questions"],
            "ranked_questions": deduction["ranked_questions"],
        },
        agent_assessments=agent_assessments,
        helpful_details_suggestions=[
            "Brand label or model markings if remembered",
            "Stickers, pins, scuffs, or attached accessories",
            "Alternate buildings or wider timeframe around loss",
        ],
        ai_mode=settings.ai_mode,
    )


@app.get("/api/investigations/{investigation_id}")
def get_investigation(investigation_id: str, user: dict[str, Any] = Depends(get_current_user)):
    with get_conn() as conn:
        inv = conn.execute("select * from investigations where id = ?", (investigation_id,)).fetchone()
        if not inv:
            raise HTTPException(status_code=404, detail="Investigation not found")
        if inv["owner_user_id"] != user["id"] and user["role"] != "staff":
            raise HTTPException(status_code=403, detail="Unauthorized access to investigation")
        return _serialize_investigation(conn, dict(inv))


@app.patch("/api/investigations/{investigation_id}")
def update_investigation(
    investigation_id: str,
    req: UpdateInvestigationRequest,
    user: dict[str, Any] = Depends(get_current_user),
):
    with get_conn() as conn:
        inv = conn.execute("select * from investigations where id = ?", (investigation_id,)).fetchone()
        if not inv:
            raise HTTPException(status_code=404, detail="Investigation not found")
        if inv["owner_user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Unauthorized")
        if req.staff_assistance_requested is not None:
            conn.execute(
                "update reports set staff_assistance_requested = ? where id = ?",
                (1 if req.staff_assistance_requested else 0, inv["primary_report_id"]),
            )
            if req.staff_assistance_requested:
                staff_users = rows_to_dicts(
                    conn.execute("select id from profiles where campus_staff_opted_in = 1").fetchall()
                )
                for su in staff_users:
                    create_notification(
                        conn,
                        su["id"],
                        "update",
                        "Staff search assistance requested",
                        f"Owner of {inv['case_code']} opted in for campus desk search assistance.",
                        case_code=inv["case_code"],
                        investigation_id=investigation_id,
                    )
        if req.additional_details and req.additional_details.strip():
            rep = dict(conn.execute("select * from reports where id = ?", (inv["primary_report_id"],)).fetchone())
            new_desc = f"{rep['description']} {sanitize_untrusted_text(req.additional_details, 500)}".strip()
            conn.execute("update reports set description = ? where id = ?", (new_desc, rep["id"]))
            upsert_report_dna_and_embeddings(
                conn, report_id=rep["id"], title=rep["title"], category=rep["category"], description=new_desc
            )
            run_investigation_cycle(
                conn,
                investigation_id,
                trigger_event="ADDITIONAL_DETAILS_ADDED",
                notify_on_match=True,
            )
        updated_inv = dict(conn.execute("select * from investigations where id = ?", (investigation_id,)).fetchone())
        return _serialize_investigation(conn, updated_inv)


@app.post("/api/investigations/{investigation_id}/clues")
def submit_clue(
    investigation_id: str,
    question_id: str = Form(...),
    answer_text: str = Form(...),
    dont_remember: bool = Form(default=False),
    image: UploadFile | None = File(default=None),
    user: dict[str, Any] = Depends(get_current_user),
):
    attachment_path: str | None = None
    if image:
        attachment_path, _, _ = _save_upload(image, is_public_safe=False)

    with get_conn() as conn:
        inv = conn.execute("select * from investigations where id = ?", (investigation_id,)).fetchone()
        if not inv:
            raise HTTPException(status_code=404, detail="Investigation not found")
        if inv["owner_user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Unauthorized")
        try:
            handle_clue_submission(
                conn,
                investigation_id=investigation_id,
                question_id=question_id,
                user_id=user["id"],
                answer_text=answer_text,
                dont_remember=dont_remember,
                attachment_path=attachment_path,
            )
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        updated_inv = dict(conn.execute("select * from investigations where id = ?", (investigation_id,)).fetchone())
        return _serialize_investigation(conn, updated_inv)


# ---------------- DOUBLE-BLIND VERIFICATION ----------------
def _build_safe_verification_questions(report_category: str) -> list[dict[str, Any]]:
    # Never leaks or hints at any secret stored in private_evidence!
    cat = (report_category or "").lower()
    if "audio" in cat or "electronics" in cat:
        q1 = "Which items or contents are inside, and is there any distinctive internal mark or serial suffix?"
    elif "wallet" in cat or "id" in cat:
        q1 = "List two specific non-sensitive items inside (e.g., transit card, store card, or photo sleeve without full numbers)."
    else:
        q1 = "Describe any private or interior detail that only the owner would know (e.g., contents, inside tag, or hidden mark)."
    return [
        {"id": "vq-1", "prompt": q1, "index": 1, "total": 2},
        {
            "id": "vq-2",
            "prompt": "When and where do you recall last handling it, and is there any secondary supporting detail (e.g., pairing name or receipt)?",
            "index": 2,
            "total": 2,
        },
    ]


def _serialize_claim(conn, claim_row: dict[str, Any]) -> dict[str, Any]:
    inv = conn.execute("select case_code from investigations where id = ?", (claim_row["investigation_id"],)).fetchone()
    cand = conn.execute("select case_code, category from reports where id = ?", (claim_row["candidate_report_id"],)).fetchone()
    questions = _build_safe_verification_questions(cand["category"] if cand else "")
    attempts = rows_to_dicts(
        conn.execute("select question_id from verification_attempts where claim_id = ?", (claim_row["id"],)).fetchall()
    )
    answered_ids = {a["question_id"] for a in attempts}
    current_q = next((q for q in questions if q["id"] not in answered_ids), questions[-1])
    if claim_row["status"] in ("awaiting_finder_approval", "approved", "rejected", "recovered"):
        current_q = None

    return {
        "id": claim_row["id"],
        "investigation_id": claim_row["investigation_id"],
        "candidate_report_id": claim_row["candidate_report_id"],
        "case_code": inv["case_code"] if inv else "",
        "candidate_code": cand["case_code"] if cand else "",
        "status": claim_row["status"],
        "attempts_used": claim_row["attempts_used"],
        "max_attempts": claim_row["max_attempts"],
        "questions": questions,
        "current_question": current_q,
        "outcome_message": claim_row["outcome_message"],
        "requires_finder_approval": True,
    }


@app.post("/api/investigations/{investigation_id}/verify")
def initiate_verification(
    investigation_id: str,
    req: InitiateVerificationRequest,
    user: dict[str, Any] = Depends(get_current_user),
):
    with get_conn() as conn:
        inv = conn.execute("select * from investigations where id = ?", (investigation_id,)).fetchone()
        if not inv:
            raise HTTPException(status_code=404, detail="Investigation not found")
        if inv["owner_user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Unauthorized")

        cand = conn.execute("select * from reports where id = ?", (req.candidate_report_id,)).fetchone()
        if not cand:
            raise HTTPException(status_code=404, detail="Candidate item not found")

        existing = conn.execute(
            "select * from claims where investigation_id = ? and candidate_report_id = ?",
            (investigation_id, req.candidate_report_id),
        ).fetchone()
        if existing:
            return _serialize_claim(conn, dict(existing))

        claim_id = str(uuid.uuid4())
        conn.execute(
            """
            insert into claims (id, investigation_id, candidate_report_id, claimant_user_id, finder_user_id, status, attempts_used, max_attempts, created_at, updated_at)
            values (?, ?, ?, ?, ?, 'in_progress', 0, ?, ?, ?)
            """,
            (
                claim_id,
                investigation_id,
                req.candidate_report_id,
                user["id"],
                cand["user_id"],
                settings.max_verification_attempts,
                now_iso(),
                now_iso(),
            ),
        )
        conn.execute("update investigations set status = 'verification', progress_step = 3, updated_at = ? where id = ?", (now_iso(), investigation_id))
        conn.execute("update reports set status = 'verification' where id = ?", (inv["primary_report_id"],))
        log_agent_event(
            conn,
            investigation_id,
            "Verification Agent",
            AgentAction.INITIATE_VERIFICATION,
            f"Started double-blind Private Ownership Check for candidate {cand['case_code']}.",
        )
        claim = dict(conn.execute("select * from claims where id = ?", (claim_id,)).fetchone())
        return _serialize_claim(conn, claim)


@app.get("/api/claims/{claim_id}")
def get_claim(claim_id: str, user: dict[str, Any] = Depends(get_current_user)):
    with get_conn() as conn:
        claim = conn.execute("select * from claims where id = ?", (claim_id,)).fetchone()
        if not claim:
            raise HTTPException(status_code=404, detail="Claim not found")
        if user["id"] not in (claim["claimant_user_id"], claim["finder_user_id"]) and user["role"] != "staff":
            raise HTTPException(status_code=403, detail="Unauthorized access to claim")
        return _serialize_claim(conn, dict(claim))


@app.post("/api/claims/{claim_id}/answer")
def submit_verification_answer(
    claim_id: str,
    question_id: str = Form(...),
    answer_text: str = Form(...),
    evidence_file: UploadFile | None = File(default=None),
    user: dict[str, Any] = Depends(get_current_user),
):
    if contains_sensitive_credentials_request(answer_text):
        raise HTTPException(status_code=400, detail="Never submit passwords, PINs, or payment details.")

    att_path: str | None = None
    if evidence_file:
        att_path, _, _ = _save_upload(evidence_file, is_public_safe=False)

    with get_conn() as conn:
        claim = conn.execute("select * from claims where id = ?", (claim_id,)).fetchone()
        if not claim:
            raise HTTPException(status_code=404, detail="Claim not found")
        if claim["claimant_user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Only the claimant may submit ownership evidence")
        if claim["attempts_used"] >= claim["max_attempts"]:
            raise HTTPException(status_code=429, detail="Maximum verification attempts reached; human review required.")

        finder_secrets = [
            r["secret_value"]
            for r in conn.execute(
                "select secret_value from private_evidence where report_id = ?",
                (claim["candidate_report_id"],),
            ).fetchall()
        ]
        inv = conn.execute("select * from investigations where id = ?", (claim["investigation_id"],)).fetchone()
        owner_secrets = [
            r["secret_value"]
            for r in conn.execute(
                "select secret_value from private_evidence where report_id = ?",
                (inv["primary_report_id"],),
            ).fetchall()
        ]

        # Combine prior attempts for holistic evaluation
        prev_answers = [
            r["claimant_answer"]
            for r in conn.execute(
                "select claimant_answer from verification_attempts where claim_id = ?", (claim_id,)
            ).fetchall()
        ]
        combined_answer = " ".join(prev_answers + [answer_text])
        eval_res = evaluate_private_verification(
            claimant_answer=combined_answer,
            finder_secrets=finder_secrets,
            owner_secrets=owner_secrets,
            has_attachment=bool(att_path),
        )

        conn.execute(
            """
            insert into verification_attempts (id, claim_id, question_id, claimant_answer, attachment_path, evaluation_score, contradiction_detected, evaluator_notes, created_at)
            values (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                claim_id,
                question_id,
                sanitize_untrusted_text(answer_text, 600),
                att_path,
                eval_res.match_score,
                1 if eval_res.contradiction_detected else 0,
                eval_res.rationale_safe,
                now_iso(),
            ),
        )

        attempts_used = int(claim["attempts_used"]) + 1
        if eval_res.decision == "pass_to_finder":
            new_status = "awaiting_finder_approval"
            # Create pending handover record awaiting finder/staff approval (no code issued yet!)
            existing_h = conn.execute("select id from handovers where claim_id = ?", (claim_id,)).fetchone()
            if not existing_h:
                conn.execute(
                    """
                    insert into handovers (
                      id, claim_id, investigation_id, code_hash, encrypted_code, status,
                      handover_location_name, handover_address, handover_instructions,
                      handover_lat, handover_lng, created_at
                    ) values (?, ?, ?, '', '', 'awaiting_finder_approval',
                      'Student Union Lost & Found Desk', 'Room 104, Main Concourse · Central Campus',
                      'Present your student ID and recovery code once approved by the finder.',
                      17.4455, 78.3491, ?)
                    """,
                    (str(uuid.uuid4()), claim_id, claim["investigation_id"], now_iso()),
                )
            create_notification(
                conn,
                claim["finder_user_id"],
                "action_required",
                "Finder approval requested",
                f"A claimant completed private verification for {inv['case_code']}. Review and approve release.",
                case_code=inv["case_code"],
                investigation_id=claim["investigation_id"],
                action_label="Review Approval",
                action_route=f"/recovery/{claim['investigation_id']}",
            )
            log_agent_event(
                conn,
                claim["investigation_id"],
                "Recovery Agent",
                AgentAction.REQUEST_FINDER_APPROVAL,
                "Ownership evidence passed verification check; finder approval requested.",
            )
        elif eval_res.contradiction_detected or attempts_used >= claim["max_attempts"]:
            new_status = "human_review_required"
            log_agent_event(
                conn,
                claim["investigation_id"],
                "Verification Agent",
                AgentAction.REQUEST_HUMAN_REVIEW,
                "Verification escalated for staff review.",
            )
        else:
            new_status = "more_info_needed"

        conn.execute(
            "update claims set status = ?, attempts_used = ?, outcome_message = ?, updated_at = ? where id = ?",
            (new_status, attempts_used, eval_res.rationale_safe, now_iso(), claim_id),
        )
        _audit(conn, user["id"], "VERIFICATION_ATTEMPT", "claim", claim_id, {"status": new_status})
        updated = dict(conn.execute("select * from claims where id = ?", (claim_id,)).fetchone())
        return _serialize_claim(conn, updated)


@app.post("/api/claims/{claim_id}/human-review")
def request_human_review(
    claim_id: str,
    req: HumanReviewRequest,
    user: dict[str, Any] = Depends(get_current_user),
):
    with get_conn() as conn:
        claim = conn.execute("select * from claims where id = ?", (claim_id,)).fetchone()
        if not claim:
            raise HTTPException(status_code=404, detail="Claim not found")
        if claim["claimant_user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Unauthorized")
        conn.execute(
            "update claims set status = 'human_review_required', outcome_message = ?, updated_at = ? where id = ?",
            ("Escalated to campus staff for human review.", now_iso(), claim_id),
        )
        log_agent_event(
            conn,
            claim["investigation_id"],
            "Verification Agent",
            AgentAction.REQUEST_HUMAN_REVIEW,
            "Human staff review requested by claimant.",
            {"reason": sanitize_untrusted_text(req.reason, 200)},
        )
        updated = dict(conn.execute("select * from claims where id = ?", (claim_id,)).fetchone())
        return _serialize_claim(conn, updated)


# ---------------- RECOVERY & ATOMIC HANDOVER ----------------
def _serialize_recovery(conn, handover_row: dict[str, Any], user: dict[str, Any]) -> dict[str, Any]:
    claim = dict(conn.execute("select * from claims where id = ?", (handover_row["claim_id"],)).fetchone())
    inv = dict(conn.execute("select * from investigations where id = ?", (handover_row["investigation_id"],)).fetchone())
    rep = dict(conn.execute("select * from reports where id = ?", (inv["primary_report_id"],)).fetchone())
    rep_summary = _build_report_summary(conn, rep)

    is_claimant = user["id"] == claim["claimant_user_id"]
    is_finder_or_staff = user["id"] == claim["finder_user_id"] or user["role"] == "staff"

    raw_code = None
    if handover_row["status"] in ("ready_for_pickup", "collected") and handover_row["encrypted_code"] and (
        is_claimant or user["role"] == "staff"
    ):
        raw_code = decrypt_recovery_code(handover_row["encrypted_code"])

    st = handover_row["status"]
    timeline = [
        {"label": "Possible match identified", "state": "done"},
        {"label": "Ownership evidence reviewed", "state": "done"},
        {
            "label": "Finder approval received",
            "state": "done" if st in ("ready_for_pickup", "collected") else "active",
        },
        {
            "label": "Collection arranged",
            "state": "done" if st == "collected" else ("active" if st == "ready_for_pickup" else "pending"),
        },
        {
            "label": "Item collected",
            "state": "done" if st == "collected" else "pending",
        },
    ]

    return {
        "id": handover_row["id"],
        "case_code": inv["case_code"],
        "investigation_id": inv["id"],
        "claim_id": claim["id"],
        "item_title": rep["title"],
        "item_image_url": rep_summary.image_url,
        "recovery_code": raw_code,
        "expires_at": handover_row["expires_at"],
        "status": st,
        "handover_location_name": handover_row["handover_location_name"],
        "handover_address": handover_row["handover_address"],
        "handover_instructions": handover_row["handover_instructions"],
        "handover_lat": handover_row["handover_lat"],
        "handover_lng": handover_row["handover_lng"],
        "timeline": timeline,
        "collected_at": handover_row["collected_at"],
        "can_approve_as_finder": bool(is_finder_or_staff and st == "awaiting_finder_approval"),
        "verification_summary": claim.get("outcome_message"),
    }


@app.get("/api/recoveries")
def list_recoveries(user: dict[str, Any] = Depends(get_current_user)):
    with get_conn() as conn:
        rows = rows_to_dicts(
            conn.execute(
                """
                select h.* from handovers h
                join claims c on c.id = h.claim_id
                where c.claimant_user_id = ? or c.finder_user_id = ? or ? = 'staff'
                order by h.created_at desc
                """,
                (user["id"], user["id"], user["role"]),
            ).fetchall()
        )
        recoveries = []
        pending = []
        for h in rows:
            s = _serialize_recovery(conn, h, user)
            if h["status"] == "awaiting_finder_approval":
                pending.append(s)
            else:
                recoveries.append(s)
        return {"recoveries": recoveries, "pending_approvals": pending}


@app.get("/api/recoveries/{case_or_recovery_id}")
def get_recovery(case_or_recovery_id: str, user: dict[str, Any] = Depends(get_current_user)):
    with get_conn() as conn:
        h = conn.execute(
            "select * from handovers where id = ? or investigation_id = ?",
            (case_or_recovery_id, case_or_recovery_id),
        ).fetchone()
        if not h:
            raise HTTPException(status_code=404, detail="Recovery record not found")
        claim = conn.execute("select * from claims where id = ?", (h["claim_id"],)).fetchone()
        if user["id"] not in (claim["claimant_user_id"], claim["finder_user_id"]) and user["role"] != "staff":
            raise HTTPException(status_code=403, detail="Unauthorized access to recovery")
        return _serialize_recovery(conn, dict(h), user)


@app.post("/api/claims/{claim_id}/finder-decision")
def finder_decision(
    claim_id: str,
    req: FinderDecisionRequest,
    user: dict[str, Any] = Depends(get_current_user),
):
    with get_conn() as conn:
        claim = conn.execute("select * from claims where id = ?", (claim_id,)).fetchone()
        if not claim:
            raise HTTPException(status_code=404, detail="Claim not found")
        if user["id"] != claim["finder_user_id"] and user["role"] != "staff":
            raise HTTPException(status_code=403, detail="Only the finder or authorized campus staff may approve release")

        inv = conn.execute("select * from investigations where id = ?", (claim["investigation_id"],)).fetchone()
        h = conn.execute("select * from handovers where claim_id = ?", (claim_id,)).fetchone()

        if req.decision == "reject":
            conn.execute(
                "update claims set status = 'rejected', outcome_message = 'Finder declined release.', updated_at = ? where id = ?",
                (now_iso(), claim_id),
            )
            create_notification(
                conn,
                claim["claimant_user_id"],
                "update",
                "Claim declined",
                f"Release was not approved for {inv['case_code']}. You may request staff review.",
                case_code=inv["case_code"],
                investigation_id=inv["id"],
            )
            return _serialize_recovery(conn, dict(h), user) if h else {"status": "rejected"}

        code = generate_recovery_code()
        expires = (datetime.now(timezone.utc) + timedelta(hours=settings.recovery_code_ttl_hours)).isoformat()
        instr = f"Bring your student ID and present recovery code {code} at the front counter. Desk hours: 8:00 AM - 8:00 PM daily."

        if h:
            conn.execute(
                """
                update handovers
                set code_hash = ?, encrypted_code = ?, status = 'ready_for_pickup',
                    handover_instructions = ?, expires_at = ?
                where id = ?
                """,
                (hash_recovery_code(code), encrypt_recovery_code(code), instr, expires, h["id"]),
            )
        else:
            conn.execute(
                """
                insert into handovers (
                  id, claim_id, investigation_id, code_hash, encrypted_code, status,
                  handover_location_name, handover_address, handover_instructions,
                  handover_lat, handover_lng, expires_at, created_at
                ) values (?, ?, ?, ?, ?, 'ready_for_pickup',
                  'Student Union Lost & Found Desk', 'Room 104, Main Concourse · Central Campus',
                  ?, 17.4455, 78.3491, ?, ?)
                """,
                (
                    str(uuid.uuid4()),
                    claim_id,
                    claim["investigation_id"],
                    hash_recovery_code(code),
                    encrypt_recovery_code(code),
                    instr,
                    expires,
                    now_iso(),
                ),
            )

        conn.execute(
            "update claims set status = 'approved', outcome_message = 'Finder approved release.', updated_at = ? where id = ?",
            (now_iso(), claim_id),
        )
        conn.execute(
            """
            update investigations
            set status = 'ready_for_recovery', progress_step = 4,
                progress_subtitle = 'Ready for safe handover at Student Union Lost & Found Desk.',
                summary_message = 'Ownership verified and approved by finder. Your secure collection code is ready.',
                updated_at = ?
            where id = ?
            """,
            (now_iso(), inv["id"]),
        )
        conn.execute("update reports set status = 'ready_for_recovery' where id = ?", (inv["primary_report_id"],))

        log_agent_event(
            conn,
            inv["id"],
            "Recovery Agent",
            AgentAction.INITIATE_RECOVERY,
            "Finder approved release. Issued cryptographic recovery code and arranged safe desk handover.",
        )
        create_notification(
            conn,
            claim["claimant_user_id"],
            "update",
            "Recovery approved",
            f"Your item for case {inv['case_code']} is ready for pickup at Student Union Lost & Found Desk.",
            case_code=inv["case_code"],
            investigation_id=inv["id"],
            action_label="View Code",
            action_route=f"/recovery/{inv['id']}",
        )
        _audit(conn, user["id"], "APPROVE_RELEASE", "claim", claim_id, {"investigation_id": inv["id"]})
        updated_h = dict(conn.execute("select * from handovers where claim_id = ?", (claim_id,)).fetchone())
        return _serialize_recovery(conn, updated_h, user)


@app.post("/api/recoveries/{recovery_id}/confirm")
def confirm_handover(
    recovery_id: str,
    req: ConfirmHandoverRequest,
    user: dict[str, Any] = Depends(get_current_user),
):
    with get_conn() as conn:
        h = conn.execute(
            "select * from handovers where id = ? or investigation_id = ?",
            (recovery_id, recovery_id),
        ).fetchone()
        if not h:
            raise HTTPException(status_code=404, detail="Recovery record not found")
        claim = conn.execute("select * from claims where id = ?", (h["claim_id"],)).fetchone()
        if user["id"] not in (claim["claimant_user_id"], claim["finder_user_id"]) and user["role"] != "staff":
            raise HTTPException(status_code=403, detail="Unauthorized handover confirmation")

        if h["status"] == "collected":
            raise HTTPException(status_code=409, detail="Recovery code has already been consumed.")
        if h["status"] != "ready_for_pickup":
            raise HTTPException(status_code=400, detail="Recovery is not ready for pickup yet.")
        if int(h["attempts_used"]) >= int(h["max_attempts"]):
            raise HTTPException(status_code=429, detail="Too many failed recovery code attempts.")
        if h["expires_at"]:
            exp = datetime.fromisoformat(h["expires_at"].replace("Z", "+00:00"))
            if datetime.now(timezone.utc) > exp:
                conn.execute("update handovers set status = 'expired' where id = ?", (h["id"],))
                raise HTTPException(status_code=410, detail="Recovery code has expired.")

        if not verify_recovery_code_hash(req.recovery_code, h["code_hash"]):
            conn.execute("update handovers set attempts_used = attempts_used + 1 where id = ?", (h["id"],))
            _audit(conn, user["id"], "HANDOVER_INVALID_CODE", "handover", h["id"])
            raise HTTPException(status_code=400, detail="Invalid recovery code.")

        ts = now_iso()
        # Atomic single-use consumption guard
        cur = conn.execute(
            "update handovers set status = 'collected', collected_at = ? where id = ? and status = 'ready_for_pickup'",
            (ts, h["id"]),
        )
        if cur.rowcount != 1:
            raise HTTPException(status_code=409, detail="Recovery code already consumed.")

        inv = dict(conn.execute("select * from investigations where id = ?", (h["investigation_id"],)).fetchone())
        conn.execute("update claims set status = 'recovered', updated_at = ? where id = ?", (ts, claim["id"]))
        conn.execute(
            """
            update investigations
            set status = 'recovered', progress_step = 4,
                progress_subtitle = 'Item collected and case closed.',
                summary_message = 'Your item has been successfully recovered.',
                updated_at = ?
            where id = ?
            """,
            (ts, inv["id"]),
        )
        conn.execute("update reports set status = 'recovered' where id in (?, ?)", (inv["primary_report_id"], claim["candidate_report_id"]))

        log_agent_event(
            conn,
            inv["id"],
            "Recovery Agent",
            AgentAction.CLOSE_CASE,
            "Recovery code consumed atomically. Item collected and case closed.",
        )
        create_notification(
            conn,
            claim["claimant_user_id"],
            "update",
            "Recovery completed",
            f"Case {inv['case_code']} is now closed. Back where it belongs.",
            case_code=inv["case_code"],
            investigation_id=inv["id"],
            action_label="View Receipt",
            action_route=f"/recovery/{inv['id']}/complete",
        )
        _audit(conn, user["id"], "HANDOVER_CONFIRMED", "handover", h["id"], {"investigation_id": inv["id"]})
        updated_h = dict(conn.execute("select * from handovers where id = ?", (h["id"],)).fetchone())
        return _serialize_recovery(conn, updated_h, user)


# ---------------- NOTIFICATIONS ----------------
@app.get("/api/notifications")
def list_notifications(user: dict[str, Any] = Depends(get_current_user)):
    with get_conn() as conn:
        rows = rows_to_dicts(
            conn.execute(
                "select * from notifications where user_id = ? order by created_at desc limit 40",
                (user["id"],),
            ).fetchall()
        )
    unread = sum(1 for r in rows if not r["is_read"])
    action_required = [
        {**r, "is_read": bool(r["is_read"])} for r in rows if r["category"] == "action_required"
    ]
    updates = [{**r, "is_read": bool(r["is_read"])} for r in rows if r["category"] != "action_required"]
    return {
        "unread_count": unread,
        "action_required": action_required,
        "updates": updates,
    }


@app.post("/api/notifications/{notification_id}/read")
def mark_notification_read(notification_id: str, user: dict[str, Any] = Depends(get_current_user)):
    with get_conn() as conn:
        conn.execute(
            "update notifications set is_read = 1 where id = ? and user_id = ?",
            (notification_id, user["id"]),
        )
    return {"status": "ok"}
