import os
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from .config import BASE_DIR, settings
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
    create_signed_file_token,
    decode_access_token,
    decrypt_recovery_code,
    encrypt_recovery_code,
    generate_recovery_code,
    hash_password,
    hash_recovery_code,
    sanitize_untrusted_text,
    verify_password,
    verify_recovery_code_hash,
    verify_signed_file_token,
)
from .services.deduction_engine import calculate_deduction_plan
from .services.demo_seed import ensure_demo_users, reset_and_seed_demo
from .services.firebase_service import (
    download_private_object,
    upload_private_object,
    verify_firebase_id_token,
)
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
from .store import get_store
from .store.base import TraceStore


@asynccontextmanager
async def lifespan(_: FastAPI):
    try:
        store = get_store()
        store.init()
        if not settings.is_vercel:
            ensure_demo_users(store)
            if store.count_demo_reports() == 0:
                reset_and_seed_demo(store)
    except Exception as exc:
        import traceback
        traceback.print_exc()
        print(f"[TRACE startup error] {exc}", flush=True)
        if not settings.is_vercel:
            raise
    yield


app = FastAPI(title="TRACE API", version="2.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _audit(
    store: TraceStore,
    actor_id: str | None,
    action: str,
    resource_type: str,
    resource_id: str,
    metadata: dict[str, Any] | None = None,
) -> None:
    store.add_audit_log(
        {
            "id": str(uuid.uuid4()),
            "actor_user_id": actor_id,
            "action": action,
            "resource_type": resource_type,
            "resource_id": resource_id,
            "metadata": metadata or {},
            "created_at": now_iso(),
        }
    )


def get_current_user(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    token = authorization.split(" ", 1)[1].strip()
    store = get_store()

    # 1. Server-side Firebase ID Token verification when Firebase is configured
    if settings.firebase_configured:
        try:
            decoded = verify_firebase_id_token(token)
            uid = decoded["uid"]
            email = (decoded.get("email") or f"{uid}@firebase.user").lower()
            full_name = (decoded.get("name") or email.split("@")[0]).strip()
            parts = [p for p in full_name.split() if p]
            initials = "".join(p[0].upper() for p in parts[:2]) or "TR"
            role = decoded.get("role", "user")
            if role not in {"user", "staff", "admin"}:
                role = "user"
            existing = store.get_profile(uid)
            if not existing:
                store.upsert_profile(
                    {
                        "id": uid,
                        "email": email,
                        "password_hash": "",
                        "full_name": full_name,
                        "initials": initials,
                        "role": role,
                        "campus_staff_opted_in": False,
                        "created_at": now_iso(),
                    },
                    update_if_exists=False,
                )
                existing = store.get_profile(uid)
            if existing:
                return existing
        except Exception:
            # Fall through to local/demo token check only if permitted
            pass

    # 2. Local / Demo JWT fallback (blocked for non-demo accounts in production)
    try:
        payload = decode_access_token(token)
        user_id = payload["sub"]
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    user = store.get_profile(user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    if settings.env == "production" and not user["email"].endswith("@trace.demo"):
        raise HTTPException(status_code=401, detail="Firebase ID token required in production")
    return user


def _profile_out(user: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": user["id"],
        "email": user["email"],
        "full_name": user["full_name"],
        "initials": user["initials"],
        "role": user["role"],
        "campus_staff_opted_in": bool(user.get("campus_staff_opted_in", False)),
    }


def _build_report_summary(
    store: TraceStore,
    report_row: dict[str, Any],
    include_image: bool = True,
    viewer_user_id: str | None = None,
) -> ReportSummaryOut:
    attrs_map = store.get_attributes_batch([report_row["id"]], include_private=False).get(report_row["id"], {})
    attrs = list(attrs_map.values())
    img_url = None
    if include_image:
        img = store.get_primary_report_image(report_row["id"])
        if img:
            path_val = img["storage_path"]
            if path_val.startswith("http://") or path_val.startswith("https://"):
                img_url = path_val
            elif img.get("is_public_safe"):
                img_url = f"/api/files/{img['id']}"
            elif viewer_user_id and viewer_user_id == report_row["user_id"]:
                sig = create_signed_file_token(img["id"], report_row["user_id"])
                img_url = f"/api/files/{img['id']}?sig={sig}"

    return ReportSummaryOut(
        id=report_row["id"],
        case_code=report_row["case_code"],
        report_type=report_row["report_type"],
        title=report_row["title"],
        category=report_row["category"],
        description=report_row["description"],
        location_name=report_row["location_name"],
        campus_zone=report_row["campus_zone"],
        latitude=report_row.get("latitude"),
        longitude=report_row.get("longitude"),
        event_time=report_row["event_time"],
        approximate_time_label=report_row.get("approximate_time_label"),
        status=report_row["status"],
        image_url=img_url,
        created_at=report_row["created_at"],
        is_demo=bool(report_row.get("is_demo", False)),
        staff_assistance_requested=bool(report_row.get("staff_assistance_requested", False)),
        public_dna=[
            ItemAttributeOut(
                id=a.get("id"),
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
    mime = file.content_type or "image/jpeg"
    fname = f"{uuid.uuid4()}{ext}"

    if settings.storage_backend == "firebase":
        gs_uri = upload_private_object(f"{sub}/{fname}", raw, mime)
        return gs_uri, raw, mime

    if settings.env == "production":
        raise RuntimeError("Local disk uploads are disabled in production; configure STORAGE_BACKEND=firebase.")

    folder = settings.upload_dir / sub
    folder.mkdir(parents=True, exist_ok=True)
    dest = folder / fname
    dest.write_bytes(raw)
    return str(dest), raw, mime


@app.get("/api/health")
def health():
    try:
        store = get_store()
        demo_seeded = store.count_demo_reports() > 0
        return {
            "status": "ok",
            "env": settings.env,
            "ai_mode": settings.ai_mode,
            "persistence_backend": settings.persistence_backend,
            "storage_backend": settings.storage_backend,
            "firebase_auth_enabled": settings.firebase_configured,
            "demo_seeded": demo_seeded,
        }
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Backend configuration error: {exc}")


@app.get("/api/files/{image_id}")
def get_image_file(
    image_id: str,
    sig: str | None = Query(default=None),
    authorization: str | None = Header(default=None),
):
    store = get_store()
    img = store.get_report_image(image_id)
    if not img:
        raise HTTPException(status_code=404, detail="Image not found")
    if not img.get("is_public_safe"):
        rep = store.get_report(img["report_id"])
        if not rep:
            raise HTTPException(status_code=404, detail="Report not found")
        authorized_via_sig = bool(sig and verify_signed_file_token(image_id, rep["user_id"], sig))
        if not authorized_via_sig:
            user = get_current_user(authorization)
            if rep["user_id"] != user["id"] and user["role"] != "staff":
                raise HTTPException(status_code=403, detail="Unauthorized image access")

    storage_path = img["storage_path"]
    if storage_path.startswith("gs://"):
        res = download_private_object(storage_path)
        if not res:
            raise HTTPException(status_code=404, detail="File missing in Cloud Storage")
        data, mime = res
        return Response(content=data, media_type=mime)

    path = Path(storage_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="File missing on disk")
    return FileResponse(path, media_type=img["mime_type"])


# ---------------- AUTH ----------------
@app.post("/api/auth/register")
def register(req: RegisterRequest):
    if settings.env == "production" and settings.firebase_configured:
        raise HTTPException(status_code=400, detail="Use Firebase Authentication client SDK to register in production.")
    email = req.email.strip().lower()
    if not email or len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Valid email and password (6+ chars) required")
    parts = [p for p in req.full_name.strip().split() if p]
    initials = "".join(p[0].upper() for p in parts[:2]) or "TR"
    uid = str(uuid.uuid4())
    store = get_store()
    if store.get_profile_by_email(email):
        raise HTTPException(status_code=409, detail="Email already registered")
    user = {
        "id": uid,
        "email": email,
        "password_hash": hash_password(req.password),
        "full_name": req.full_name.strip() or "TRACE User",
        "initials": initials,
        "role": "user",
        "campus_staff_opted_in": False,
        "created_at": now_iso(),
    }
    store.upsert_profile(user, update_if_exists=False)
    token = create_access_token(user["id"], user["email"], user["role"])
    return {"token": token, "user": _profile_out(user)}


@app.post("/api/auth/login")
def login(req: LoginRequest):
    if settings.env == "production" and settings.firebase_configured:
        raise HTTPException(status_code=400, detail="Use Firebase Authentication client SDK to sign in in production.")
    email = req.email.strip().lower()
    store = get_store()
    user = store.get_profile_by_email(email)
    if not user or not verify_password(req.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"], user["email"], user["role"])
    return {"token": token, "user": _profile_out(user)}


@app.post("/api/auth/demo-login")
def demo_login(req: DemoLoginRequest):
    persona_map = {
        "owner": "demo-owner-alex",
        "finder": "demo-finder-maya",
        "staff": "demo-staff-jordan",
    }
    uid = persona_map[req.persona]
    store = get_store()
    ensure_demo_users(store)
    if store.count_demo_reports() == 0:
        reset_and_seed_demo(store)
    user = store.get_profile(uid)
    if not user:
        raise HTTPException(status_code=500, detail="Demo user unavailable")
    token = create_access_token(user["id"], user["email"], user["role"])
    return {"token": token, "user": _profile_out(user)}


@app.get("/api/auth/me")
def get_me(user: dict[str, Any] = Depends(get_current_user)):
    return _profile_out(user)


@app.patch("/api/auth/me")
def update_me(req: UpdateProfileRequest, user: dict[str, Any] = Depends(get_current_user)):
    store = get_store()
    patch: dict[str, Any] = {}
    if req.full_name:
        parts = [p for p in req.full_name.strip().split() if p]
        initials = "".join(p[0].upper() for p in parts[:2]) or user["initials"]
        patch["full_name"] = req.full_name.strip()
        patch["initials"] = initials
    if req.campus_staff_opted_in is not None:
        patch["campus_staff_opted_in"] = bool(req.campus_staff_opted_in)
    updated = store.update_profile_fields(user["id"], patch) if patch else user
    return _profile_out(updated)


# ---------------- DEMO WORKSPACE ----------------
@app.post("/api/demo/reset")
def demo_reset(user: dict[str, Any] = Depends(get_current_user)):
    if not user["email"].endswith("@trace.demo") and user["role"] != "staff":
        raise HTTPException(status_code=403, detail="Demo actions are restricted to the isolated demo workspace")
    return reset_and_seed_demo(get_store())


@app.post("/api/demo/simulate-matching-found")
def demo_simulate_matching_found(user: dict[str, Any] = Depends(get_current_user)):
    if not user["email"].endswith("@trace.demo") and user["role"] != "staff":
        raise HTTPException(status_code=403, detail="Demo actions are restricted to the isolated demo workspace")
    store = get_store()
    ensure_demo_users(store)
    rep_id = f"demo-rep-fnd-jacket-{uuid.uuid4().hex[:6]}"
    case_code = f"FND-{uuid.uuid4().hex[:4].upper()}"
    now = datetime.now(timezone.utc)

    store.create_report(
        {
            "id": rep_id,
            "case_code": case_code,
            "user_id": "demo-finder-maya",
            "report_type": "found",
            "title": "Indigo Denim Jacket",
            "category": "Clothing",
            "description": "Medium dark indigo denim jacket found after afternoon seminar in Arts Building row 4.",
            "location_name": "Arts Building Lecture Hall",
            "campus_zone": "Central Campus & Dining",
            "latitude": 17.4442,
            "longitude": 78.3479,
            "event_time": (now - timedelta(hours=1)).isoformat(),
            "approximate_time_label": "3:40 PM",
            "status": "searching",
            "staff_assistance_requested": False,
            "is_demo": True,
            "created_at": now_iso(),
        }
    )
    upsert_report_dna_and_embeddings(
        store,
        report_id=rep_id,
        title="Indigo Denim Jacket",
        category="Clothing",
        description="Medium dark indigo denim jacket found in Arts Building lecture hall row 4.",
        user_overrides={"colour": "Indigo", "material": "denim"},
    )
    store.add_private_evidence(
        {
            "id": str(uuid.uuid4()),
            "report_id": rep_id,
            "owner_user_id": "demo-finder-maya",
            "evidence_type": "owner_secret",
            "prompt_label": "Private verification detail",
            "secret_value": "Silver geometric pin inside left pocket",
            "created_at": now_iso(),
        }
    )
    resumed = resume_waiting_investigations_for_new_report(store, rep_id)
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
    is_demo = user["email"].endswith("@trace.demo")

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
        saved_path, img_bytes, mime = _save_upload(image, is_public_safe=False)

    store = get_store()
    ts = now_iso()
    store.create_report(
        {
            "id": rep_id,
            "case_code": case_code,
            "user_id": user["id"],
            "report_type": report_type,
            "title": safe_title,
            "category": sanitize_untrusted_text(category, 80),
            "description": safe_desc,
            "location_name": sanitize_untrusted_text(location_name, 160),
            "campus_zone": sanitize_untrusted_text(campus_zone, 120),
            "latitude": latitude,
            "longitude": longitude,
            "event_time": event_dt.isoformat(),
            "approximate_time_label": sanitize_untrusted_text(approximate_time_label, 80),
            "status": "searching",
            "staff_assistance_requested": False,
            "is_demo": is_demo,
            "created_at": ts,
        }
    )

    if saved_path:
        store.add_report_image(
            {
                "id": str(uuid.uuid4()),
                "report_id": rep_id,
                "storage_path": saved_path,
                "is_public_safe": False,
                "mime_type": mime,
                "created_at": ts,
            }
        )

    overrides = {
        "brand": brand,
        "colour": colour,
        "shape": shape,
        "material": material,
        "distinctive_markings": distinguishing_characteristics,
    }
    upsert_report_dna_and_embeddings(
        store,
        report_id=rep_id,
        title=safe_title,
        category=category,
        description=f"{safe_desc} {distinguishing_characteristics}".strip(),
        user_overrides=overrides,
        image_bytes=img_bytes,
        mime_type=mime,
    )

    if private_evidence.strip():
        store.add_private_evidence(
            {
                "id": str(uuid.uuid4()),
                "report_id": rep_id,
                "owner_user_id": user["id"],
                "evidence_type": "owner_secret",
                "prompt_label": "Private verification detail",
                "secret_value": sanitize_untrusted_text(private_evidence, 600),
                "created_at": ts,
            }
        )

    inv_id = str(uuid.uuid4())
    store.create_investigation(
        {
            "id": inv_id,
            "case_code": case_code,
            "primary_report_id": rep_id,
            "owner_user_id": user["id"],
            "status": "searching",
            "summary_message": "AI is analyzing your report...",
            "progress_step": 1,
            "progress_subtitle": "Analyzing report details.",
            "questions_asked": 0,
            "max_questions": settings.max_deduction_questions,
            "is_demo": is_demo,
            "created_at": ts,
            "updated_at": ts,
        }
    )

    run_investigation_cycle(
        store,
        inv_id,
        trigger_event="REPORT_SUBMITTED",
        idempotency_key=f"{inv_id}:INIT",
        notify_on_match=True,
    )
    resume_waiting_investigations_for_new_report(store, rep_id)
    _audit(store, user["id"], "CREATE_REPORT", "report", rep_id, {"report_type": report_type, "case_code": case_code})

    rep_row = store.get_report(rep_id)
    inv_row = store.get_investigation(inv_id)
    summary = _build_report_summary(store, rep_row, viewer_user_id=user["id"])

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
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    include_demo: bool = True,
):
    cutoff_iso = ""
    if date_range in {"1d", "7d", "30d"}:
        days = int(date_range[:-1])
        cutoff_iso = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    store = get_store()
    rows, total = store.list_reports(
        q=q,
        report_type=report_type,
        category=category,
        location=location,
        cutoff_iso=cutoff_iso,
        limit=limit,
        offset=offset,
        include_demo=include_demo,
    )
    return {"items": [_build_report_summary(store, r) for r in rows], "total": total}


@app.get("/api/reports/{report_id}")
def get_public_report(report_id: str):
    store = get_store()
    row = store.get_report(report_id)
    if not row:
        raise HTTPException(status_code=404, detail="Report not found")
    return _build_report_summary(store, row)


# ---------------- MY CASES & INVESTIGATIONS ----------------
@app.get("/api/cases")
def get_my_cases(status: str = "all", include_demo: bool = True, user: dict[str, Any] = Depends(get_current_user)):
    store = get_store()
    all_rows = store.list_user_investigations(user["id"], include_demo=include_demo)
    priority = {"action_required": 0, "verification": 1, "ready_for_recovery": 2, "searching": 3, "recovered": 4}
    all_rows.sort(key=lambda r: (priority.get(r["status"], 9), r["updated_at"]))

    active_cases = sum(1 for r in all_rows if r["status"] != "recovered")
    actions_required = sum(1 for r in all_rows if r["status"] in ("action_required", "verification"))
    recovered_items = sum(1 for r in all_rows if r["status"] == "recovered")

    count_map = store.count_candidates_batch([r["id"] for r in all_rows])
    total_matches = 0
    cases_out: list[dict[str, Any]] = []

    for r in all_rows:
        c_count = count_map.get(r["id"], 0)
        total_matches += c_count
        if status != "all" and r["status"] != status:
            continue
        rep_row = store.get_report(r["primary_report_id"])
        if not rep_row:
            continue
        rep_summary = _build_report_summary(store, rep_row, viewer_user_id=user["id"])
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
                "report_type": rep_row["report_type"],
                "title": rep_row["title"],
                "location_name": rep_row["location_name"],
                "reported_date": datetime.fromisoformat(rep_row["created_at"].replace("Z", "+00:00")).strftime("%b %d, %Y"),
                "status": r["status"],
                "latest_update": r["summary_message"],
                "next_action_label": next_label,
                "next_action_route": next_route,
                "candidate_count": c_count,
                "image_url": rep_summary.image_url,
                "is_demo": bool(r.get("is_demo", False)),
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


def _serialize_investigation(store: TraceStore, inv_row: dict[str, Any]) -> InvestigationDetailOut:
    rep_row = store.get_report(inv_row["primary_report_id"])
    primary_summary = _build_report_summary(store, rep_row, viewer_user_id=inv_row["owner_user_id"])
    cand_rows = store.list_candidate_matches(inv_row["id"])

    candidates_out = []
    for c in cand_rows:
        c_rep = store.get_report(c["candidate_report_id"])
        if not c_rep:
            continue
        c_sum = _build_report_summary(store, c_rep)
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
                    "visual_score": c.get("visual_score"),
                    "semantic_score": c.get("semantic_score"),
                    "attribute_score": c.get("attribute_score"),
                    "location_score": c.get("location_score"),
                    "timestamp_score": c.get("timestamp_score"),
                    "supporting_evidence": c.get("supporting_evidence", []),
                    "conflicting_evidence": c.get("conflicting_evidence", []),
                    "missing_information": c.get("missing_information", []),
                    "assessment": c.get("assessment", ""),
                    "recommended_next_action": c.get("recommended_next_action", ""),
                    "is_heuristic_note": "Uncalibrated heuristic compatibility score for ranking only; not proof of ownership.",
                },
            }
        )

    q_rows = store.list_clue_questions(inv_row["id"])
    active_q = None
    history_q = []
    asked_count = len(q_rows)
    remaining_q = max(1, int(inv_row["max_questions"]) - asked_count + 1)

    for q in q_rows:
        resp = store.get_clue_response_for_question(q["id"])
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

    events = store.list_agent_events(inv_row["id"])

    all_ids = [rep_row["id"]] + [c["candidate_report_id"] for c in cand_rows]
    attrs_batch = store.get_attributes_batch(all_ids, include_private=False)
    primary_attrs = attrs_batch.get(rep_row["id"], {})
    cand_attrs_map = {cid: attrs_batch.get(cid, {}) for cid in all_ids[1:]}

    deduction = calculate_deduction_plan(
        candidates=cand_rows,
        candidate_attrs_map=cand_attrs_map,
        primary_attrs=primary_attrs,
        already_asked_keys={q["attribute_key"] for q in q_rows},
        questions_asked_count=sum(1 for q in q_rows if q["answered"]),
    )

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
        for e in store.list_evidence_edges(inv_row["id"])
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
                "details": ev.get("details", {}),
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
    store = get_store()
    inv = store.get_investigation(investigation_id)
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found")
    if inv["owner_user_id"] != user["id"] and user["role"] != "staff":
        raise HTTPException(status_code=403, detail="Unauthorized access to investigation")
    return _serialize_investigation(store, inv)


@app.patch("/api/investigations/{investigation_id}")
def update_investigation(
    investigation_id: str,
    req: UpdateInvestigationRequest,
    user: dict[str, Any] = Depends(get_current_user),
):
    store = get_store()
    inv = store.get_investigation(investigation_id)
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found")
    if inv["owner_user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Unauthorized")

    if req.staff_assistance_requested is not None:
        store.update_report_fields(inv["primary_report_id"], {"staff_assistance_requested": req.staff_assistance_requested})
        if req.staff_assistance_requested:
            for su in store.list_staff_profiles():
                create_notification(
                    store,
                    su["id"],
                    "update",
                    "Staff search assistance requested",
                    f"Owner of {inv['case_code']} opted in for campus desk search assistance.",
                    case_code=inv["case_code"],
                    investigation_id=investigation_id,
                )
    if req.additional_details and req.additional_details.strip():
        rep = store.get_report(inv["primary_report_id"])
        new_desc = f"{rep['description']} {sanitize_untrusted_text(req.additional_details, 500)}".strip()
        store.update_report_fields(rep["id"], {"description": new_desc})
        upsert_report_dna_and_embeddings(
            store, report_id=rep["id"], title=rep["title"], category=rep["category"], description=new_desc
        )
        run_investigation_cycle(
            store,
            investigation_id,
            trigger_event="ADDITIONAL_DETAILS_ADDED",
            notify_on_match=True,
        )
    return _serialize_investigation(store, store.get_investigation(investigation_id))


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

    store = get_store()
    inv = store.get_investigation(investigation_id)
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found")
    if inv["owner_user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Unauthorized")
    try:
        handle_clue_submission(
            store,
            investigation_id=investigation_id,
            question_id=question_id,
            user_id=user["id"],
            answer_text=answer_text,
            dont_remember=dont_remember,
            attachment_path=attachment_path,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return _serialize_investigation(store, store.get_investigation(investigation_id))


# ---------------- DOUBLE-BLIND VERIFICATION ----------------
def _build_safe_verification_questions(report_category: str) -> list[dict[str, Any]]:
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


def _current_candidate_snapshot(store: TraceStore, investigation_id: str) -> list[dict[str, Any]]:
    rows = store.list_candidate_matches(investigation_id)
    out = []
    for r in rows:
        rep = store.get_report(r["candidate_report_id"])
        out.append(
            {
                "candidate_report_id": r["candidate_report_id"],
                "case_code": rep["case_code"] if rep else "",
                "title": rep["title"] if rep else "",
                "score": round(float(r["overall_score"]), 4),
                "status_label": r["status_label"],
            }
        )
    return out


def _serialize_claim(store: TraceStore, claim_row: dict[str, Any]) -> dict[str, Any]:
    inv = store.get_investigation(claim_row["investigation_id"])
    cand = store.get_report(claim_row["candidate_report_id"])
    questions = _build_safe_verification_questions(cand["category"] if cand else "")
    attempts = store.list_verification_attempts(claim_row["id"])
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
        "outcome_message": claim_row.get("outcome_message"),
        "requires_finder_approval": True,
    }


@app.post("/api/investigations/{investigation_id}/verify")
def initiate_verification(
    investigation_id: str,
    req: InitiateVerificationRequest,
    user: dict[str, Any] = Depends(get_current_user),
):
    store = get_store()
    inv = store.get_investigation(investigation_id)
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found")
    if inv["owner_user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Unauthorized")
    cand = store.get_report(req.candidate_report_id)
    if not cand:
        raise HTTPException(status_code=404, detail="Candidate item not found")

    existing = store.get_claim_by_inv_candidate(investigation_id, req.candidate_report_id)
    if existing:
        return _serialize_claim(store, existing)

    claim_id = str(uuid.uuid4())
    ts = now_iso()
    claim = {
        "id": claim_id,
        "investigation_id": investigation_id,
        "candidate_report_id": req.candidate_report_id,
        "claimant_user_id": user["id"],
        "finder_user_id": cand["user_id"],
        "status": "in_progress",
        "attempts_used": 0,
        "max_attempts": settings.max_verification_attempts,
        "outcome_message": None,
        "created_at": ts,
        "updated_at": ts,
    }
    store.create_claim(claim)
    store.update_investigation_fields(investigation_id, {"status": "verification", "progress_step": 3, "updated_at": ts})
    store.update_report_fields(inv["primary_report_id"], {"status": "verification"})
    log_agent_event(
        store,
        investigation_id,
        "Verification Agent",
        AgentAction.INITIATE_VERIFICATION,
        f"Started double-blind Private Ownership Check for candidate {cand['case_code']}.",
        {"candidate_snapshot": _current_candidate_snapshot(store, investigation_id)},
    )
    return _serialize_claim(store, claim)


@app.get("/api/claims/{claim_id}")
def get_claim(claim_id: str, user: dict[str, Any] = Depends(get_current_user)):
    store = get_store()
    claim = store.get_claim(claim_id)
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    if user["id"] not in (claim["claimant_user_id"], claim["finder_user_id"]) and user["role"] != "staff":
        raise HTTPException(status_code=403, detail="Unauthorized access to claim")
    return _serialize_claim(store, claim)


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

    store = get_store()
    claim = store.get_claim(claim_id)
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    if claim["claimant_user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Only the claimant may submit ownership evidence")
    if claim["attempts_used"] >= claim["max_attempts"]:
        raise HTTPException(status_code=429, detail="Maximum verification attempts reached; human review required.")

    inv = store.get_investigation(claim["investigation_id"])
    finder_secrets = store.get_private_secrets(claim["candidate_report_id"])
    owner_secrets = store.get_private_secrets(inv["primary_report_id"])
    prev_answers = [a["claimant_answer"] for a in store.list_verification_attempts(claim_id)]

    eval_res = evaluate_private_verification(
        claimant_answer=" ".join(prev_answers + [answer_text]),
        finder_secrets=finder_secrets,
        owner_secrets=owner_secrets,
        has_attachment=bool(att_path),
    )

    ts = now_iso()
    store.add_verification_attempt(
        {
            "id": str(uuid.uuid4()),
            "claim_id": claim_id,
            "question_id": question_id,
            "claimant_answer": sanitize_untrusted_text(answer_text, 600),
            "attachment_path": att_path,
            "evaluation_score": eval_res.match_score,
            "contradiction_detected": eval_res.contradiction_detected,
            "evaluator_notes": eval_res.rationale_safe,
            "created_at": ts,
        }
    )

    attempts_used = int(claim["attempts_used"]) + 1
    if eval_res.decision == "pass_to_finder":
        new_status = "awaiting_finder_approval"
        if not store.get_handover_by_claim(claim_id):
            store.upsert_handover(
                {
                    "id": str(uuid.uuid4()),
                    "claim_id": claim_id,
                    "investigation_id": claim["investigation_id"],
                    "code_hash": "",
                    "encrypted_code": "",
                    "status": "awaiting_finder_approval",
                    "handover_location_name": "Student Union Lost & Found Desk",
                    "handover_address": "Room 104, Main Concourse · Central Campus",
                    "handover_instructions": "Present your student ID and recovery code once approved by the finder.",
                    "handover_lat": 17.4455,
                    "handover_lng": 78.3491,
                    "attempts_used": 0,
                    "max_attempts": settings.max_recovery_attempts,
                    "expires_at": None,
                    "collected_at": None,
                    "created_at": ts,
                }
            )
        create_notification(
            store,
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
            store,
            claim["investigation_id"],
            "Recovery Agent",
            AgentAction.REQUEST_FINDER_APPROVAL,
            "Ownership evidence passed verification check; finder approval requested.",
            {"candidate_snapshot": _current_candidate_snapshot(store, claim["investigation_id"])},
        )
    elif eval_res.contradiction_detected or attempts_used >= claim["max_attempts"]:
        new_status = "human_review_required"
        log_agent_event(
            store,
            claim["investigation_id"],
            "Verification Agent",
            AgentAction.REQUEST_HUMAN_REVIEW,
            "Verification escalated for staff review.",
            {"candidate_snapshot": _current_candidate_snapshot(store, claim["investigation_id"])},
        )
    else:
        new_status = "more_info_needed"

    store.update_claim_fields(
        claim_id,
        {"status": new_status, "attempts_used": attempts_used, "outcome_message": eval_res.rationale_safe, "updated_at": ts},
    )
    _audit(store, user["id"], "VERIFICATION_ATTEMPT", "claim", claim_id, {"status": new_status})
    return _serialize_claim(store, store.get_claim(claim_id))


@app.post("/api/claims/{claim_id}/human-review")
def request_human_review(
    claim_id: str,
    req: HumanReviewRequest,
    user: dict[str, Any] = Depends(get_current_user),
):
    store = get_store()
    claim = store.get_claim(claim_id)
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    if claim["claimant_user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Unauthorized")
    store.update_claim_fields(
        claim_id,
        {"status": "human_review_required", "outcome_message": "Escalated to campus staff for human review.", "updated_at": now_iso()},
    )
    log_agent_event(
        store,
        claim["investigation_id"],
        "Verification Agent",
        AgentAction.REQUEST_HUMAN_REVIEW,
        "Human staff review requested by claimant.",
        {"reason": sanitize_untrusted_text(req.reason, 200)},
    )
    return _serialize_claim(store, store.get_claim(claim_id))


# ---------------- RECOVERY & ATOMIC HANDOVER ----------------
def _serialize_recovery(store: TraceStore, handover_row: dict[str, Any], user: dict[str, Any]) -> dict[str, Any]:
    claim = store.get_claim(handover_row["claim_id"])
    inv = store.get_investigation(handover_row["investigation_id"])
    rep = store.get_report(inv["primary_report_id"])
    rep_summary = _build_report_summary(store, rep, viewer_user_id=user["id"])

    is_claimant = user["id"] == claim["claimant_user_id"]
    is_finder_or_staff = user["id"] == claim["finder_user_id"] or user["role"] == "staff"

    raw_code = None
    if handover_row["status"] in ("ready_for_pickup", "collected") and handover_row.get("encrypted_code") and (
        is_claimant or user["role"] == "staff"
    ):
        raw_code = decrypt_recovery_code(handover_row["encrypted_code"])

    st = handover_row["status"]
    timeline = [
        {"label": "Possible match identified", "state": "done"},
        {"label": "Ownership evidence reviewed", "state": "done"},
        {"label": "Finder approval received", "state": "done" if st in ("ready_for_pickup", "collected") else "active"},
        {
            "label": "Collection arranged",
            "state": "done" if st == "collected" else ("active" if st == "ready_for_pickup" else "pending"),
        },
        {"label": "Item collected", "state": "done" if st == "collected" else "pending"},
    ]

    return {
        "id": handover_row["id"],
        "case_code": inv["case_code"],
        "investigation_id": inv["id"],
        "claim_id": claim["id"],
        "item_title": rep["title"],
        "item_image_url": rep_summary.image_url,
        "recovery_code": raw_code,
        "expires_at": handover_row.get("expires_at"),
        "status": st,
        "handover_location_name": handover_row["handover_location_name"],
        "handover_address": handover_row["handover_address"],
        "handover_instructions": handover_row["handover_instructions"],
        "handover_lat": handover_row["handover_lat"],
        "handover_lng": handover_row["handover_lng"],
        "timeline": timeline,
        "collected_at": handover_row.get("collected_at"),
        "can_approve_as_finder": bool(is_finder_or_staff and st == "awaiting_finder_approval"),
        "verification_summary": claim.get("outcome_message"),
    }


@app.get("/api/recoveries")
def list_recoveries(user: dict[str, Any] = Depends(get_current_user)):
    store = get_store()
    rows = store.list_user_handovers(user["id"], is_staff=(user["role"] == "staff"))
    recoveries = []
    pending = []
    for h in rows:
        s = _serialize_recovery(store, h, user)
        if h["status"] == "awaiting_finder_approval":
            pending.append(s)
        else:
            recoveries.append(s)
    return {"recoveries": recoveries, "pending_approvals": pending}


@app.get("/api/recoveries/{case_or_recovery_id}")
def get_recovery(case_or_recovery_id: str, user: dict[str, Any] = Depends(get_current_user)):
    store = get_store()
    h = store.get_handover(case_or_recovery_id)
    if not h:
        raise HTTPException(status_code=404, detail="Recovery record not found")
    claim = store.get_claim(h["claim_id"])
    if user["id"] not in (claim["claimant_user_id"], claim["finder_user_id"]) and user["role"] != "staff":
        raise HTTPException(status_code=403, detail="Unauthorized access to recovery")
    return _serialize_recovery(store, h, user)


@app.post("/api/claims/{claim_id}/finder-decision")
def finder_decision(
    claim_id: str,
    req: FinderDecisionRequest,
    user: dict[str, Any] = Depends(get_current_user),
):
    store = get_store()
    claim = store.get_claim(claim_id)
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    if user["id"] != claim["finder_user_id"] and user["role"] != "staff":
        raise HTTPException(status_code=403, detail="Only the finder or authorized campus staff may approve release")

    inv = store.get_investigation(claim["investigation_id"])
    h = store.get_handover_by_claim(claim_id)

    if req.decision == "reject":
        store.update_claim_fields(claim_id, {"status": "rejected", "outcome_message": "Finder declined release.", "updated_at": now_iso()})
        create_notification(
            store,
            claim["claimant_user_id"],
            "update",
            "Claim declined",
            f"Release was not approved for {inv['case_code']}. You may request staff review.",
            case_code=inv["case_code"],
            investigation_id=inv["id"],
        )
        return _serialize_recovery(store, h, user) if h else {"status": "rejected"}

    code = generate_recovery_code()
    expires = (datetime.now(timezone.utc) + timedelta(hours=settings.recovery_code_ttl_hours)).isoformat()
    instr = f"Bring your student ID and present recovery code {code} at the front counter. Desk hours: 8:00 AM - 8:00 PM daily."

    handover_id = h["id"] if h else str(uuid.uuid4())
    store.upsert_handover(
        {
            "id": handover_id,
            "claim_id": claim_id,
            "investigation_id": claim["investigation_id"],
            "code_hash": hash_recovery_code(code),
            "encrypted_code": encrypt_recovery_code(code),
            "status": "ready_for_pickup",
            "handover_location_name": "Student Union Lost & Found Desk",
            "handover_address": "Room 104, Main Concourse · Central Campus",
            "handover_instructions": instr,
            "handover_lat": 17.4455,
            "handover_lng": 78.3491,
            "attempts_used": h.get("attempts_used", 0) if h else 0,
            "max_attempts": settings.max_recovery_attempts,
            "expires_at": expires,
            "collected_at": None,
            "created_at": h["created_at"] if h else now_iso(),
        }
    )

    ts = now_iso()
    store.update_claim_fields(claim_id, {"status": "approved", "outcome_message": "Finder approved release.", "updated_at": ts})
    store.update_investigation_fields(
        inv["id"],
        {
            "status": "ready_for_recovery",
            "progress_step": 4,
            "progress_subtitle": "Ready for safe handover at Student Union Lost & Found Desk.",
            "summary_message": "Ownership verified and approved by finder. Your secure collection code is ready.",
            "updated_at": ts,
        },
    )
    store.update_report_fields(inv["primary_report_id"], {"status": "ready_for_recovery"})

    log_agent_event(
        store,
        inv["id"],
        "Recovery Agent",
        AgentAction.INITIATE_RECOVERY,
        "Finder approved release. Issued cryptographic recovery code and arranged safe desk handover.",
        {"candidate_snapshot": _current_candidate_snapshot(store, inv["id"])},
    )
    create_notification(
        store,
        claim["claimant_user_id"],
        "update",
        "Recovery approved",
        f"Your item for case {inv['case_code']} is ready for pickup at Student Union Lost & Found Desk.",
        case_code=inv["case_code"],
        investigation_id=inv["id"],
        action_label="View Code",
        action_route=f"/recovery/{inv['id']}",
    )
    _audit(store, user["id"], "APPROVE_RELEASE", "claim", claim_id, {"investigation_id": inv["id"]})
    return _serialize_recovery(store, store.get_handover_by_claim(claim_id), user)


@app.post("/api/recoveries/{recovery_id}/confirm")
def confirm_handover(
    recovery_id: str,
    req: ConfirmHandoverRequest,
    user: dict[str, Any] = Depends(get_current_user),
):
    store = get_store()
    h = store.get_handover(recovery_id)
    if not h:
        raise HTTPException(status_code=404, detail="Recovery record not found")
    claim = store.get_claim(h["claim_id"])
    if user["id"] not in (claim["claimant_user_id"], claim["finder_user_id"]) and user["role"] != "staff":
        raise HTTPException(status_code=403, detail="Unauthorized handover confirmation")

    if h["status"] == "collected":
        raise HTTPException(status_code=409, detail="Recovery code has already been consumed.")
    if h["status"] != "ready_for_pickup":
        raise HTTPException(status_code=400, detail="Recovery is not ready for pickup yet.")
    if int(h.get("attempts_used", 0)) >= int(h.get("max_attempts", 5)):
        raise HTTPException(status_code=429, detail="Too many failed recovery code attempts.")
    if h.get("expires_at"):
        exp = datetime.fromisoformat(h["expires_at"].replace("Z", "+00:00"))
        if datetime.now(timezone.utc) > exp:
            store.update_handover_fields(h["id"], {"status": "expired"})
            raise HTTPException(status_code=410, detail="Recovery code has expired.")

    if not verify_recovery_code_hash(req.recovery_code, h["code_hash"]):
        store.increment_handover_attempts(h["id"])
        _audit(store, user["id"], "HANDOVER_INVALID_CODE", "handover", h["id"])
        raise HTTPException(status_code=400, detail="Invalid recovery code.")

    ts = now_iso()
    if not store.atomic_consume_handover(h["id"], ts):
        raise HTTPException(status_code=409, detail="Recovery code already consumed.")

    inv = store.get_investigation(h["investigation_id"])
    store.update_claim_fields(claim["id"], {"status": "recovered", "updated_at": ts})
    store.update_investigation_fields(
        inv["id"],
        {
            "status": "recovered",
            "progress_step": 4,
            "progress_subtitle": "Item collected and case closed.",
            "summary_message": "Your item has been successfully recovered.",
            "updated_at": ts,
        },
    )
    store.update_report_fields(inv["primary_report_id"], {"status": "recovered"})
    store.update_report_fields(claim["candidate_report_id"], {"status": "recovered"})

    log_agent_event(
        store,
        inv["id"],
        "Recovery Agent",
        AgentAction.CLOSE_CASE,
        "Recovery code consumed atomically. Item collected and case closed.",
        {"candidate_snapshot": _current_candidate_snapshot(store, inv["id"])},
    )
    create_notification(
        store,
        claim["claimant_user_id"],
        "update",
        "Recovery completed",
        f"Case {inv['case_code']} is now closed. Back where it belongs.",
        case_code=inv["case_code"],
        investigation_id=inv["id"],
        action_label="View Receipt",
        action_route=f"/recovery/{inv['id']}/complete",
    )
    _audit(store, user["id"], "HANDOVER_CONFIRMED", "handover", h["id"], {"investigation_id": inv["id"]})
    return _serialize_recovery(store, store.get_handover(h["id"]), user)


# ---------------- NOTIFICATIONS ----------------
@app.get("/api/notifications")
def list_notifications(user: dict[str, Any] = Depends(get_current_user)):
    store = get_store()
    rows = store.list_notifications(user["id"], limit=40)
    unread = sum(1 for r in rows if not r.get("is_read"))
    action_required = [r for r in rows if r["category"] == "action_required"]
    updates = [r for r in rows if r["category"] != "action_required"]
    return {"unread_count": unread, "action_required": action_required, "updates": updates}


@app.post("/api/notifications/{notification_id}/read")
def mark_notification_read(notification_id: str, user: dict[str, Any] = Depends(get_current_user)):
    store = get_store()
    store.mark_notification_read(notification_id, user["id"])
    return {"status": "ok"}


# ---------------- OPTIONAL CLOUD RUN SINGLE-CONTAINER SPA SERVING ----------------
_FRONTEND_DIST = BASE_DIR / "frontend" / "dist"
if not settings.is_vercel and _FRONTEND_DIST.exists():
    _ASSETS_DIR = _FRONTEND_DIST / "assets"
    if _ASSETS_DIR.exists():
        app.mount("/assets", StaticFiles(directory=str(_ASSETS_DIR)), name="spa-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = _FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(_FRONTEND_DIST / "index.html")
