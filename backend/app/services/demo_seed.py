import uuid
from datetime import datetime, timedelta, timezone
from ..security import (
    encrypt_recovery_code,
    generate_recovery_code,
    hash_password,
    hash_recovery_code,
)
from ..store import get_store
from ..store.base import TraceStore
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
        "campus_staff_opted_in": False,
    },
    {
        "id": "demo-finder-maya",
        "email": "maya.chen@trace.demo",
        "full_name": "Maya Chen",
        "initials": "MC",
        "role": "user",
        "campus_staff_opted_in": False,
    },
    {
        "id": "demo-staff-jordan",
        "email": "campus.desk@trace.demo",
        "full_name": "Jordan Patel (Campus Desk)",
        "initials": "JP",
        "role": "staff",
        "campus_staff_opted_in": True,
    },
]

IMG_EARBUDS_1 = "https://lh3.googleusercontent.com/aida/ALJJyrAlAjj7dqZVXqrBpZUb8NZmTHpSJjgXI52-liYVrKR0GS1LAzJfQXQETqVcI9ckXaluzcMlslt1ULkv4eOb0KlgaV-oxVjRpHGiKWybOtE29KoJ5NlLa7Snayyh14rgrpYRL1PQSEB77dpGWHaQH5ee_PCMPzNiLSzIMX6UOPP9WFTA_owD0Bs_RS7IIP-pX1EqolWUTocqDJHXYtxbJW_xvZgqhicevzueW41-bRKrsxHxVoVABiDXNjh01OW2Jw"
IMG_EARBUDS_2 = "https://lh3.googleusercontent.com/aida/ALJJyrAqqJ2HLrOfEWDopoIbGTzB2nGPU01sPPM4L0esWD785Ya27cm8o1FtijeckcFqg_S4wyv8u4AKXkxPnXki-S5aTO2hPxSZNqLkfNz3j_OBwGreXx77eU2JnEd0h_5TsfqqPIA0OCIFJruYIDdBwzmKwG8NZUrvHILq8WGnR6G63nUrkCwIARr_VTlxy3MmRoHumw99CVy8qR6xEb0tOvaHZ-wriSc1vMYLXwW937zKyWUpprBs30fTUfMn9JBZ3g"
IMG_EARBUDS_3 = "https://lh3.googleusercontent.com/aida/ALJJyrBBjmLOm8N6oF_4Xx9qdWka5oLni2JluGYM2Zv46c4DxSi1C39vQ6mUXERbpfRzKjghoJwuVL-GISfXCmoZQiSkuyrSdTcVdJBlLwfA4MTahTX_rQoLjDR5acFMrUI-wGR5JK5rYxirnmkL3fzIoRiqBeCT8Zg6YgSapAhRJZ-i2PLKHVVe5-I1XK1HJ9RtmMcMc49JNUVyv5Q9LMDPuBLL6WI2FT1eOfZ1DZMH7RMAxwK2u5FwEO0jNH2YWCtMsA"
IMG_BOTTLE = "https://lh3.googleusercontent.com/aida/ALJJyrDjBpz4OO_TYjyIdOH365OLgjPRyfMrBri9oxBUcKIKl4v4plM2uNIAUqCqPm4Kw1HORKTsOQDb1TQdZXo93oEv7AOt-z1vOUPnTPhH7r9BYh7WfYVuK6IApJgvHk6GyrsVcDGU35bWxZrjB09F1C2o37Qhmatw_sH71gEQ5-7sBFhgre3v04bDYiDY-WmJZu3wUh5MUm6-AQ3fSCZ3BQqqMLkRiZPU7Wmw6_fRcMtqfkbaYPjnY7UgSrD8MQ"
IMG_WALLET = "https://lh3.googleusercontent.com/aida/ALJJyrB7lOwbqTljtnELIiH0bGOYQtvo3qJd4gFNueAPqjCgW-X8GR4DtL_1C41rORZ89MCq4WMmQwlKbYTIIPskrdNr9VaCUvboCRWtcGB1_TdciLFO13a7ORuUF1uY2URIakhfoz7uZE-RL4F963oJq-SkMUq3w8k5ayKWB6EihaZLTqyDjo1uZLHBgGo0kVUf6Hwsx8KKLVE38YiiwLWa7-RaGse7xae-KWag_1tQHC4EcVK6VBHWRtbxqtnr_Y0"
IMG_KEYS = "https://lh3.googleusercontent.com/aida/ALJJyrCkWn910cr3cHk05JJvW5blVMpV2RmQMZn88fDlqI7fOJ-7eXQkFvLGao3YG1lNbh9RfH-Wzh99p4vCDp4SzFPTN9CV7ZI8bnRW--XecF9bvjHLPTgkQItHDXxCL4-X5SbEWrJvzkokBfAoErkkSYbPb5H9JcEgHmbs_jRYnRzgKJTNeSJmsqqZfs9ZbruQZxw6kNa8l7rd5kynfvFlbc2I2eid4x0hhvtmsyscmZHSM7NfbnbIpSUPLVX-"
IMG_JACKET = "https://lh3.googleusercontent.com/aida/ALJJyrB-BM5-RD20VHkQ9mqbf_m1tMDMZyNXlh2QIAWY9bK1TWNn_L75SrN1cB6LiJt26rnXraAZ8NChkfRHoJfPbdWmexkpFIqohhcYiUmXfzuluP-27O0brfnZLqcM7jFFAeOrxfalBi2FGtDo7yrOmNF1HNBqWjcRHvOTZIq4SY5g1BOyYgAHHAsr8zx4zN3VmlFXDpjQwMo-uZrV8EvzTskQtRyitaSeuDdMoyuIWbG4DKah_Cpm0OFpz_dR"


def ensure_demo_users(store: TraceStore) -> None:
    pw = hash_password("trace-demo-2026")
    ts = now_iso()
    for u in DEMO_USERS:
        store.upsert_profile({**u, "password_hash": pw, "created_at": ts}, update_if_exists=False)


def _insert_report(
    store: TraceStore,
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
    store.create_report(
        {
            "id": report_id,
            "case_code": case_code,
            "user_id": user_id,
            "report_type": report_type,
            "title": title,
            "category": category,
            "description": description,
            "location_name": location_name,
            "campus_zone": campus_zone,
            "latitude": lat,
            "longitude": lng,
            "event_time": event_time,
            "approximate_time_label": approx_time,
            "status": status,
            "staff_assistance_requested": False,
            "is_demo": True,
            "created_at": ts,
        }
    )
    if image_url:
        store.add_report_image(
            {
                "id": str(uuid.uuid4()),
                "report_id": report_id,
                "storage_path": image_url,
                "is_public_safe": True,
                "mime_type": "image/jpeg",
                "created_at": ts,
            }
        )

    upsert_report_dna_and_embeddings(
        store,
        report_id=report_id,
        title=title,
        category=category,
        description=description,
        user_overrides=overrides,
    )

    if private_secret:
        store.add_private_evidence(
            {
                "id": str(uuid.uuid4()),
                "report_id": report_id,
                "owner_user_id": user_id,
                "evidence_type": "owner_secret",
                "prompt_label": "Private verification detail",
                "secret_value": private_secret,
                "created_at": ts,
            }
        )


def reset_and_seed_demo(store: TraceStore | None = None) -> dict[str, str | int]:
    st = store or get_store()
    now = datetime.now(timezone.utc)

    st.clear_demo_data([u["id"] for u in DEMO_USERS])
    ensure_demo_users(st)

    _insert_report(
        st,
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
        st,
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
        st,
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

    _insert_report(
        st,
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
        st,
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
        st,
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
        st,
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
        st,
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
        st,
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
        st,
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

    _insert_report(
        st,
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

    _insert_report(
        st,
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

    _insert_report(
        st,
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

    inv_2048_id = "demo-inv-trc-2048"
    st.create_investigation(
        {
            "id": inv_2048_id,
            "case_code": "TRC-2048",
            "primary_report_id": "demo-rep-trc-2048",
            "owner_user_id": "demo-owner-alex",
            "status": "searching",
            "summary_message": "",
            "progress_step": 1,
            "progress_subtitle": "",
            "questions_asked": 0,
            "max_questions": 3,
            "is_demo": True,
            "created_at": now_iso(),
            "updated_at": now_iso(),
        }
    )
    run_investigation_cycle(
        st,
        inv_2048_id,
        trigger_event="REPORT_SUBMITTED",
        idempotency_key="demo-seed-2048",
        notify_on_match=True,
    )

    inv_2019_id = "demo-inv-trc-2019"
    st.create_investigation(
        {
            "id": inv_2019_id,
            "case_code": "TRC-2019",
            "primary_report_id": "demo-rep-trc-2019",
            "owner_user_id": "demo-owner-alex",
            "status": "searching",
            "summary_message": "",
            "progress_step": 1,
            "progress_subtitle": "",
            "questions_asked": 0,
            "max_questions": 3,
            "is_demo": True,
            "created_at": now_iso(),
            "updated_at": now_iso(),
        }
    )
    run_investigation_cycle(
        st,
        inv_2019_id,
        trigger_event="REPORT_SUBMITTED",
        idempotency_key="demo-seed-2019",
        notify_on_match=False,
    )

    inv_2031_id = "demo-inv-trc-2031"
    st.create_investigation(
        {
            "id": inv_2031_id,
            "case_code": "TRC-2031",
            "primary_report_id": "demo-rep-trc-2031",
            "owner_user_id": "demo-owner-alex",
            "status": "ready_for_recovery",
            "summary_message": "Ownership verified and approved by finder. Your collection code is ready at Student Union Desk.",
            "progress_step": 4,
            "progress_subtitle": "Ready for safe handover at Student Union Lost & Found Desk.",
            "questions_asked": 0,
            "max_questions": 3,
            "is_demo": True,
            "created_at": now_iso(),
            "updated_at": now_iso(),
        }
    )
    claim_2031_id = "demo-claim-trc-2031"
    st.create_claim(
        {
            "id": claim_2031_id,
            "investigation_id": inv_2031_id,
            "candidate_report_id": "demo-rep-fnd-4110",
            "claimant_user_id": "demo-owner-alex",
            "finder_user_id": "demo-finder-maya",
            "status": "approved",
            "attempts_used": 1,
            "max_attempts": 3,
            "outcome_message": "Ownership verified and approved by finder.",
            "created_at": now_iso(),
            "updated_at": now_iso(),
        }
    )
    code_2031 = generate_recovery_code()
    st.upsert_handover(
        {
            "id": "demo-handover-trc-2031",
            "claim_id": claim_2031_id,
            "investigation_id": inv_2031_id,
            "code_hash": hash_recovery_code(code_2031),
            "encrypted_code": encrypt_recovery_code(code_2031),
            "status": "ready_for_pickup",
            "handover_location_name": "Student Union Lost & Found Desk",
            "handover_address": "Room 104, Main Concourse · Central Campus",
            "handover_instructions": f"Bring your student ID and present recovery code {code_2031} at the front counter. Desk hours: 8:00 AM - 8:00 PM daily.",
            "handover_lat": 17.4455,
            "handover_lng": 78.3491,
            "attempts_used": 0,
            "max_attempts": 5,
            "expires_at": (now + timedelta(hours=23, minutes=45)).isoformat(),
            "collected_at": None,
            "created_at": now_iso(),
        }
    )
    create_notification(
        st,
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
