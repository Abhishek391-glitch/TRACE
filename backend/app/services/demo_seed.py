import uuid
from datetime import datetime, timedelta, timezone
from ..database import get_conn, json_dumps
from ..security import (
    encrypt_recovery_code,
    generate_recovery_code,
    hash_password,
    hash_recovery_code,
)
from .orchestrator import (
    create_notification,
    now_iso,
    run_investigation_cycle,
    upsert_report_dna_and_embeddings,
)

DEMO_USERS = [
    {
        "id": "demo-owner-alex",
        "email": "alex.rivera@trace.demo",
        "full_name": "Alex Rivera",
        "initials": "AR",
        "role": "user",
        "campus_staff_opted_in": 0,
    },
    {
        "id": "demo-finder-maya",
        "email": "maya.chen@trace.demo",
        "full_name": "Maya Chen",
        "initials": "MC",
        "role": "user",
        "campus_staff_opted_in": 0,
    },
    {
        "id": "demo-staff-jordan",
        "email": "campus.desk@trace.demo",
        "full_name": "Jordan Patel (Campus Desk)",
        "initials": "JP",
        "role": "staff",
        "campus_staff_opted_in": 1,
    },
]

# Stitch public preview thumbnails (paired with frontend SVG fallback if offline)
IMG_EARBUDS_1 = "https://lh3.googleusercontent.com/aida/ALJJyrAlAjj7dqZVXqrBpZUb8NZmTHpSJjgXI52-liYVrKR0GS1LAzJfQXQETqVcI9ckXaluzcMlslt1ULkv4eOb0KlgaV-oxVjRpHGiKWybOtE29KoJ5NlLa7Snayyh14rgrpYRL1PQSEB77dpGWHaQH5ee_PCMPzNiLSzIMX6UOPP9WFTA_owD0Bs_RS7IIP-pX1EqolWUTocqDJHXYtxbJW_xvZgqhicevzueW41-bRKrsxHxVoVABiDXNjh01OW2Jw"
IMG_EARBUDS_2 = "https://lh3.googleusercontent.com/aida/ALJJyrAqqJ2HLrOfEWDopoIbGTzB2nGPU01sPPM4L0esWD785Ya27cm8o1FtijeckcFqg_S4wyv8u4AKXkxPnXki-S5aTO2hPxSZNqLkfNz3j_OBwGreXx77eU2JnEd0h_5TsfqqPIA0OCIFJruYIDdBwzmKwG8NZUrvHILq8WGnR6G63nUrkCwIARr_VTlxy3MmRoHumw99CVy8qR6xEb0tOvaHZ-wriSc1vMYLXwW937zKyWUpprBs30fTUfMn9JBZ3g"
IMG_EARBUDS_3 = "https://lh3.googleusercontent.com/aida/ALJJyrBBjmLOm8N6oF_4Xx9qdWka5oLni2JluGYM2Zv46c4DxSi1C39vQ6mUXERbpfRzKjghoJwuVL-GISfXCmoZQiSkuyrSdTcVdJBlLwfA4MTahTX_rQoLjDR5acFMrUI-wGR5JK5rYxirnmkL3fzIoRiqBeCT8Zg6YgSapAhRJZ-i2PLKHVVe5-I1XK1HJ9RtmMcMc49JNUVyv5Q9LMDPuBLL6WI2FT1eOfZ1DZMH7RMAxwK2u5FwEO0jNH2YWCtMsA"
IMG_BOTTLE = "https://lh3.googleusercontent.com/aida/ALJJyrDjBpz4OO_TYjyIdOH365OLgjPRyfMrBri9oxBUcKIKl4v4plM2uNIAUqCqPm4Kw1HORKTsOQDb1TQdZXo93oEv7AOt-z1vOUPnTPhH7r9BYh7WfYVuK6IApJgvHk6GyrsVcDGU35bWxZrjB09F1C2o37Qhmatw_sH71gEQ5-7sBFhgre3v04bDYiDY-WmJZu3wUh5MUm6-AQ3fSCZ3BQqqMLkRiZPU7Wmw6_fRcMtqfkbaYPjnY7UgSrD8MQ"
IMG_WALLET = "https://lh3.googleusercontent.com/aida/ALJJyrB7lOwbqTljtnELIiH0bGOYQtvo3qJd4gFNueAPqjCgW-X8GR4DtL_1C41rORZ89MCq4WMmQwlKbYTIIPskrdNr9VaCUvboCRWtcGB1_TdciLFO13a7ORuUF1uY2URIakhfoz7uZE-RL4F963oJq-SkMUq3w8k5ayKWB6EihaZLTqyDjo1uZLHBgGo0kVUf6Hwsx8KKLVE38YiiwLWa7-RaGse7xae-KWag_1tQHC4EcVK6VBHWRtbxqtnr_Y0"
IMG_KEYS = "https://lh3.googleusercontent.com/aida/ALJJyrCkWn910cr3cHk05JJvW5blVMpV2RmQMZn88fDlqI7fOJ-7eXQkFvLGao3YG1lNbh9RfH-Wzh99p4vCDp4SzFPTN9CV7ZI8bnRW--XecF9bvjHLPTgkQItHDXxCL4-X5SbEWrJvzkokBfAoErkkSYbPb5H9JcEgHmbs_jRYnRzgKJTNeSJmsqqZfs9ZbruQZxw6kNa8l7rd5kynfvFlbc2I2eid4x0hhvtmsyscmZHSM7NfbnbIpSUPLVX-"
IMG_JACKET = "https://lh3.googleusercontent.com/aida/ALJJyrB-BM5-RD20VHkQ9mqbf_m1tMDMZyNXlh2QIAWY9bK1TWNn_L75SrN1cB6LiJt26rnXraAZ8NChkfRHoJfPbdWmexkpFIqohhcYiUmXfzuluP-27O0brfnZLqcM7jFFAeOrxfalBi2FGtDo7yrOmNF1HNBqWjcRHvOTZIq4SY5g1BOyYgAHHAsr8zx4zN3VmlFXDpjQwMo-uZrV8EvzTskQtRyitaSeuDdMoyuIWbG4DKah_Cpm0OFpz_dR"


def ensure_demo_users(conn) -> None:
    pw = hash_password("trace-demo-2026")
    ts = now_iso()
    for u in DEMO_USERS:
        conn.execute(
            """
            insert into profiles (id, email, password_hash, full_name, initials, role, campus_staff_opted_in, created_at)
            values (?, ?, ?, ?, ?, ?, ?, ?)
            on conflict(id) do nothing
            """,
            (u["id"], u["email"], pw, u["full_name"], u["initials"], u["role"], u["campus_staff_opted_in"], ts),
        )


def _insert_report(
    conn,
    report_id: str,
    case_code: str,
    user_id: str,
    report_type: str,
    title: str,
    category: str,
    description: str,
    location_name: str,
    campus_zone: str,
    lat: float,
    lng: float,
    event_time: str,
    approx_time: str,
    image_url: str | None = None,
    overrides: dict[str, str] | None = None,
    private_secret: str | None = None,
    status: str = "searching",
) -> None:
    ts = now_iso()
    conn.execute(
        """
        insert into reports (
          id, case_code, user_id, report_type, title, category, description,
          location_name, campus_zone, latitude, longitude, event_time,
          approximate_time_label, status, staff_assistance_requested, is_demo, created_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
        """,
        (
            report_id,
            case_code,
            user_id,
            report_type,
            title,
            category,
            description,
            location_name,
            campus_zone,
            lat,
            lng,
            event_time,
            approx_time,
            status,
            ts,
        ),
    )
    if image_url:
        conn.execute(
            """
            insert into report_images (id, report_id, storage_path, is_public_safe, mime_type, created_at)
            values (?, ?, ?, 1, 'image/jpeg', ?)
            """,
            (str(uuid.uuid4()), report_id, image_url, ts),
        )

    upsert_report_dna_and_embeddings(
        conn,
        report_id=report_id,
        title=title,
        category=category,
        description=description,
        user_overrides=overrides,
    )

    if private_secret:
        conn.execute(
            """
            insert into private_evidence (id, report_id, owner_user_id, evidence_type, prompt_label, secret_value, created_at)
            values (?, ?, ?, 'owner_secret', 'Private verification detail', ?, ?)
            """,
            (str(uuid.uuid4()), report_id, user_id, private_secret, ts),
        )


def reset_and_seed_demo() -> dict[str, str | int]:
    now = datetime.now(timezone.utc)
    with get_conn() as conn:
        # Clear previous isolated demo records cleanly
        conn.execute("delete from notifications where user_id in ('demo-owner-alex', 'demo-finder-maya', 'demo-staff-jordan')")
        conn.execute("delete from investigations where is_demo = 1")
        conn.execute("delete from reports where is_demo = 1")
        ensure_demo_users(conn)

        # 1-3: Three competing black wireless earbuds cases (Found)
        _insert_report(
            conn,
            report_id="demo-rep-fnd-4102",
            case_code="FND-4102",
            user_id="demo-finder-maya",
            report_type="found",
            title="Matte Black Earbuds Case",
            category="Electronics & Audio",
            description="SoundCore matte black wireless earbuds charging case found near patio seating. Light scuff mark on top right corner of lid. No carabiner clip.",
            location_name="Campus Cafeteria Patio",
            campus_zone="Central Campus & Dining",
            lat=17.4449,
            lng=78.3498,
            event_time=(now - timedelta(hours=3, minutes=15)).isoformat(),
            approx_time="10:15 AM",
            image_url=IMG_EARBUDS_1,
            overrides={
                "brand": "SoundCore",
                "colour": "Matte Black",
                "surface_condition": "matte finish",
                "scratches": "Light scuff mark on top right corner of lid",
                "attached_accessories": "none",
                "stickers": "none",
            },
            private_secret="Only the right earbud is inside the case; serial ends in 48B; tiny silver scratch on inside hinge",
        )

        _insert_report(
            conn,
            report_id="demo-rep-fnd-4089",
            case_code="FND-4089",
            user_id="demo-finder-maya",
            report_type="found",
            title="Black Wireless Earbuds Case",
            category="Electronics & Audio",
            description="Glossy black wireless earbuds charging case found on a study table. Clean lid with no scratches and no carabiner.",
            location_name="Main Library Study Hall",
            campus_zone="Library & Student Union",
            lat=17.4461,
            lng=78.3484,
            event_time=(now - timedelta(hours=2, minutes=30)).isoformat(),
            approx_time="11:00 AM",
            image_url=IMG_EARBUDS_2,
            overrides={
                "brand": "SoundCore",
                "colour": "Glossy Black",
                "surface_condition": "glossy finish",
                "scratches": "none observed",
                "attached_accessories": "none",
                "stickers": "none",
            },
            private_secret="Both earbuds inside; white sticker dot under the lid",
        )

        _insert_report(
            conn,
            report_id="demo-rep-fnd-3994",
            case_code="FND-3994",
            user_id="demo-staff-jordan",
            report_type="found",
            title="Earbuds Case with Carabiner",
            category="Electronics & Audio",
            description="Black wireless earbuds case with a silver carabiner clip attached and a blue star sticker on the front.",
            location_name="Student Union Lounge",
            campus_zone="Library & Student Union",
            lat=17.4455,
            lng=78.3491,
            event_time=(now - timedelta(hours=18)).isoformat(),
            approx_time="4:20 PM",
            image_url=IMG_EARBUDS_3,
            overrides={
                "brand": "Anker",
                "colour": "Black",
                "surface_condition": "matte finish",
                "scratches": "Heavy bottom scuffs",
                "attached_accessories": "Silver carabiner clip",
                "stickers": "Blue star sticker",
            },
            private_secret="Contains left earbud only; blue silicone sleeve",
        )

        # 4-9: Additional realistic campus items (Found & Lost lookalikes)
        _insert_report(
            conn,
            report_id="demo-rep-fnd-4110",
            case_code="FND-4110",
            user_id="demo-finder-maya",
            report_type="found",
            title="Blue Insulated Bottle",
            category="Water Bottles & Accessories",
            description="24oz slate blue stainless steel insulated bottle with black loop cap.",
            location_name="North Quad Bench",
            campus_zone="North Academic Quad",
            lat=17.4472,
            lng=78.3492,
            event_time=(now - timedelta(days=1)).isoformat(),
            approx_time="2:00 PM",
            image_url=IMG_BOTTLE,
            overrides={"brand": "Hydro Flask", "colour": "Slate Blue", "material": "stainless steel"},
            private_secret="Mountain sticker on bottom; initials AR etched under cap",
            status="ready_for_recovery",
        )

        _insert_report(
            conn,
            report_id="demo-rep-fnd-4115",
            case_code="FND-4115",
            user_id="demo-staff-jordan",
            report_type="found",
            title="Brown Leather Wallet",
            category="Wallets & IDs",
            description="Dark brown leather bifold wallet turned in at library desk. Card details kept private.",
            location_name="Main Library 2nd Floor",
            campus_zone="Library & Student Union",
            lat=17.4461,
            lng=78.3484,
            event_time=(now - timedelta(days=1, hours=4)).isoformat(),
            approx_time="11:30 AM",
            image_url=IMG_WALLET,
            overrides={"brand": "Fossil", "colour": "Dark Brown", "material": "leather"},
            private_secret="Contains metro pass and library card ending 772",
            status="verification",
        )

        _insert_report(
            conn,
            report_id="demo-rep-fnd-4120",
            case_code="FND-4120",
            user_id="demo-finder-maya",
            report_type="found",
            title="Silver Keyring with Tag",
            category="Keys",
            description="Silver keyring with three brass/silver keys and a dark fabric wrist tag.",
            location_name="Science Hall Entrance",
            campus_zone="North Academic Quad",
            lat=17.4468,
            lng=78.3506,
            event_time=(now - timedelta(days=1, hours=6)).isoformat(),
            approx_time="9:10 AM",
            image_url=IMG_KEYS,
            overrides={"colour": "Silver", "material": "metal", "attached_accessories": "dark fabric tag"},
            private_secret="Tiny brass bike lock key + tag embroidered Lab 3B",
        )

        _insert_report(
            conn,
            report_id="demo-rep-fnd-4125",
            case_code="FND-4125",
            user_id="demo-staff-jordan",
            report_type="found",
            title="Black Over-Ear Headphones",
            category="Electronics & Audio",
            description="Matte black over-ear wireless headphones in soft pouch.",
            location_name="Arts Building",
            campus_zone="Central Campus & Dining",
            lat=17.4442,
            lng=78.3479,
            event_time=(now - timedelta(days=2)).isoformat(),
            approx_time="3:00 PM",
            overrides={"brand": "Sony", "colour": "Matte Black", "shape": "over-ear headband"},
            private_secret="Yellow zip tie on pouch zipper",
        )

        _insert_report(
            conn,
            report_id="demo-rep-fnd-4130",
            case_code="FND-4130",
            user_id="demo-finder-maya",
            report_type="found",
            title="Black Silicone Earbuds Sleeve",
            category="Electronics & Audio",
            description="Empty black silicone protective sleeve only, no charging case inside.",
            location_name="Campus Cafeteria",
            campus_zone="Central Campus & Dining",
            lat=17.4449,
            lng=78.3498,
            event_time=(now - timedelta(days=2)).isoformat(),
            approx_time="1:00 PM",
            overrides={"colour": "Black", "material": "silicone"},
        )

        _insert_report(
            conn,
            report_id="demo-rep-fnd-4135",
            case_code="FND-4135",
            user_id="demo-staff-jordan",
            report_type="found",
            title="Navy Canvas Backpack",
            category="Bags & Backpacks",
            description="Medium navy canvas backpack with tan suede bottom.",
            location_name="Student Union",
            campus_zone="Library & Student Union",
            lat=17.4455,
            lng=78.3491,
            event_time=(now - timedelta(days=3)).isoformat(),
            approx_time="5:15 PM",
            overrides={"colour": "Navy", "material": "canvas"},
            private_secret="Spiral notebook with calculus notes inside front pocket",
        )

        _insert_report(
            conn,
            report_id="demo-rep-fnd-4140",
            case_code="FND-4140",
            user_id="demo-finder-maya",
            report_type="found",
            title="Black Leather Cardholder",
            category="Wallets & IDs",
            description="Slim black leather card sleeve found near vending machines.",
            location_name="Science Hall",
            campus_zone="North Academic Quad",
            lat=17.4468,
            lng=78.3506,
            event_time=(now - timedelta(days=3)).isoformat(),
            approx_time="12:40 PM",
            overrides={"colour": "Black", "material": "leather"},
        )

        # 11: Signature Lost Report (NO PHOTOGRAPH) — TRC-2048
        _insert_report(
            conn,
            report_id="demo-rep-trc-2048",
            case_code="TRC-2048",
            user_id="demo-owner-alex",
            report_type="lost",
            title="Black Wireless Earbuds Case",
            category="Electronics & Audio",
            description="Black wireless earbuds charging case (SoundCore). Left it on a table near the campus cafeteria south window around 9:45 AM.",
            location_name="Campus Cafeteria — South Seating Area",
            campus_zone="Central Campus & Dining",
            lat=17.4449,
            lng=78.3498,
            event_time=(now - timedelta(hours=3, minutes=45)).isoformat(),
            approx_time="Around 9:45 AM",
            image_url=None,
            overrides={"brand": "SoundCore", "colour": "Black"},
            private_secret="Only the right earbud was inside; tiny silver scratch on the inside hinge",
        )

        # 12: Ready-for-recovery case — TRC-2031
        _insert_report(
            conn,
            report_id="demo-rep-trc-2031",
            case_code="TRC-2031",
            user_id="demo-owner-alex",
            report_type="lost",
            title="Blue Insulated Water Bottle",
            category="Water Bottles & Accessories",
            description="Slate blue 24oz Hydro Flask bottle left on North Quad bench.",
            location_name="North Quad Bench",
            campus_zone="North Academic Quad",
            lat=17.4472,
            lng=78.3492,
            event_time=(now - timedelta(days=1, hours=2)).isoformat(),
            approx_time="Around 12:00 PM",
            image_url=IMG_BOTTLE,
            overrides={"brand": "Hydro Flask", "colour": "Slate Blue"},
            private_secret="Mountain sticker on bottom; initials AR etched under cap",
            status="ready_for_recovery",
        )

        # 13: No-match ongoing reverse search case — TRC-2019
        _insert_report(
            conn,
            report_id="demo-rep-trc-2019",
            case_code="TRC-2019",
            user_id="demo-owner-alex",
            report_type="lost",
            title="Indigo Denim Jacket",
            category="Clothing",
            description="Medium size dark indigo denim jacket left in Arts Building lecture hall row 4.",
            location_name="Arts Building Lecture Hall",
            campus_zone="Central Campus & Dining",
            lat=17.4442,
            lng=78.3479,
            event_time=(now - timedelta(days=2)).isoformat(),
            approx_time="Around 2:15 PM",
            image_url=IMG_JACKET,
            overrides={"colour": "Indigo", "material": "denim"},
            status="searching",
        )

        # Create Investigations for Alex's 3 lost cases and run the REAL agentic orchestrator
        inv_2048_id = "demo-inv-trc-2048"
        conn.execute(
            """
            insert into investigations (id, case_code, primary_report_id, owner_user_id, status, summary_message, progress_step, progress_subtitle, is_demo, created_at, updated_at)
            values (?, 'TRC-2048', 'demo-rep-trc-2048', 'demo-owner-alex', 'searching', '', 1, '', 1, ?, ?)
            """,
            (inv_2048_id, now_iso(), now_iso()),
        )
        run_investigation_cycle(
            conn,
            inv_2048_id,
            trigger_event="REPORT_SUBMITTED",
            idempotency_key="demo-seed-2048",
            notify_on_match=True,
        )

        inv_2019_id = "demo-inv-trc-2019"
        conn.execute(
            """
            insert into investigations (id, case_code, primary_report_id, owner_user_id, status, summary_message, progress_step, progress_subtitle, is_demo, created_at, updated_at)
            values (?, 'TRC-2019', 'demo-rep-trc-2019', 'demo-owner-alex', 'searching', '', 1, '', 1, ?, ?)
            """,
            (inv_2019_id, now_iso(), now_iso()),
        )
        run_investigation_cycle(
            conn,
            inv_2019_id,
            trigger_event="REPORT_SUBMITTED",
            idempotency_key="demo-seed-2019",
            notify_on_match=False,
        )

        # Ready-for-recovery pre-existing case TRC-2031
        inv_2031_id = "demo-inv-trc-2031"
        conn.execute(
            """
            insert into investigations (id, case_code, primary_report_id, owner_user_id, status, summary_message, progress_step, progress_subtitle, is_demo, created_at, updated_at)
            values (?, 'TRC-2031', 'demo-rep-trc-2031', 'demo-owner-alex', 'ready_for_recovery',
              'Ownership verified and approved by finder. Your collection code is ready at Student Union Desk.',
              4, 'Ready for safe handover at Student Union Lost & Found Desk.', 1, ?, ?)
            """,
            (inv_2031_id, now_iso(), now_iso()),
        )
        claim_2031_id = "demo-claim-trc-2031"
        conn.execute(
            """
            insert into claims (id, investigation_id, candidate_report_id, claimant_user_id, finder_user_id, status, attempts_used, max_attempts, outcome_message, created_at, updated_at)
            values (?, ?, 'demo-rep-fnd-4110', 'demo-owner-alex', 'demo-finder-maya', 'approved', 1, 3, 'Ownership verified and approved by finder.', ?, ?)
            """,
            (claim_2031_id, inv_2031_id, now_iso(), now_iso()),
        )
        code_2031 = generate_recovery_code()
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
                "demo-handover-trc-2031",
                claim_2031_id,
                inv_2031_id,
                hash_recovery_code(code_2031),
                encrypt_recovery_code(code_2031),
                f"Bring your student ID and present recovery code {code_2031} at the front counter. Desk hours: 8:00 AM - 8:00 PM daily.",
                (now + timedelta(hours=23, minutes=45)).isoformat(),
                now_iso(),
            ),
        )
        create_notification(
            conn,
            "demo-owner-alex",
            "update",
            "Recovery approved",
            "Your blue insulated water bottle is ready for pickup at Student Union Desk.",
            case_code="TRC-2031",
            investigation_id=inv_2031_id,
            action_label="View Code",
            action_route=f"/recovery/{inv_2031_id}",
        )

    return {"status": "seeded", "seeded_reports": 13, "active_case_id": inv_2048_id}
