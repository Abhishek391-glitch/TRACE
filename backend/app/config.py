from pathlib import Path
from pydantic import BaseModel
import os
from dotenv import load_dotenv
from .services.secret_manager import load_secret_from_gcp

BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BASE_DIR / ".env")

_DEV_SECRET_FALLBACK = "trace-dev-secret-change-in-production-32bytes"


def _resolve_secret(env_name: str, secret_id: str, project_id: str, use_sm: bool, default: str = "") -> str:
    val = os.getenv(env_name, "").strip()
    if val:
        return val
    if use_sm and project_id:
        fetched = load_secret_from_gcp(secret_id, project_id)
        if fetched:
            return fetched
    return default


class Settings(BaseModel):
    env: str = os.getenv("TRACE_ENV", "development").strip().lower()
    gcp_project_id: str = (os.getenv("GCP_PROJECT_ID") or os.getenv("FIREBASE_PROJECT_ID") or "").strip()
    use_secret_manager: bool = os.getenv("USE_SECRET_MANAGER", "false").strip().lower() == "true"

    persistence_backend: str = os.getenv(
        "PERSISTENCE_BACKEND",
        "firestore" if os.getenv("TRACE_ENV", "development").strip().lower() == "production" else "sqlite",
    ).strip().lower()
    storage_backend: str = os.getenv(
        "STORAGE_BACKEND",
        "firebase" if os.getenv("TRACE_ENV", "development").strip().lower() == "production" else "local",
    ).strip().lower()

    cors_origins: list[str] = [
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if o.strip()
    ]

    gemini_api_key: str = ""
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()
    gemini_fallback_model: str = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.5-flash-lite").strip()
    gemini_embedding_model: str = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001").strip()
    gemini_multimodal_embedding_model: str = os.getenv(
        "GEMINI_MULTIMODAL_EMBEDDING_MODEL", "gemini-embedding-2"
    ).strip()

    firebase_project_id: str = (os.getenv("FIREBASE_PROJECT_ID") or os.getenv("GCP_PROJECT_ID") or "").strip()
    firebase_storage_bucket: str = os.getenv("FIREBASE_STORAGE_BUCKET", "").strip()
    google_application_credentials: str = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    firebase_service_account_json: str = ""

    auth_secret: str = ""
    db_path: Path = Path(os.getenv("TRACE_DB_PATH", str(BASE_DIR / "backend" / "data" / "trace.db")))
    upload_dir: Path = Path(os.getenv("TRACE_UPLOAD_DIR", str(BASE_DIR / "backend" / "data" / "uploads")))

    max_deduction_questions: int = int(os.getenv("MAX_DEDUCTION_QUESTIONS", "3"))
    max_verification_attempts: int = int(os.getenv("MAX_VERIFICATION_ATTEMPTS", "3"))
    recovery_code_ttl_hours: int = int(os.getenv("RECOVERY_CODE_TTL_HOURS", "24"))
    max_recovery_attempts: int = int(os.getenv("MAX_RECOVERY_ATTEMPTS", "5"))

    # Configurable matching weights
    weight_visual: float = float(os.getenv("MATCH_WEIGHT_VISUAL", "0.30"))
    weight_semantic: float = float(os.getenv("MATCH_WEIGHT_SEMANTIC", "0.25"))
    weight_attribute: float = float(os.getenv("MATCH_WEIGHT_ATTRIBUTE", "0.25"))
    weight_location: float = float(os.getenv("MATCH_WEIGHT_LOCATION", "0.12"))
    weight_timestamp: float = float(os.getenv("MATCH_WEIGHT_TIMESTAMP", "0.08"))

    def model_post_init(self, __context) -> None:
        proj = self.gcp_project_id or self.firebase_project_id
        self.gemini_api_key = _resolve_secret("GEMINI_API_KEY", "TRACE_GEMINI_API_KEY", proj, self.use_secret_manager)
        self.auth_secret = _resolve_secret(
            "TRACE_AUTH_SECRET", "TRACE_AUTH_SECRET", proj, self.use_secret_manager, _DEV_SECRET_FALLBACK
        )
        self.firebase_service_account_json = _resolve_secret(
            "FIREBASE_SERVICE_ACCOUNT_JSON", "TRACE_FIREBASE_SA_JSON", proj, self.use_secret_manager
        )

    @property
    def ai_mode(self) -> str:
        return "gemini_live" if bool(self.gemini_api_key) else "limited_local"

    @property
    def firebase_configured(self) -> bool:
        return bool(self.firebase_project_id)

    def validate_runtime(self) -> None:
        if self.persistence_backend not in {"firestore", "sqlite"}:
            raise RuntimeError(f"Unsupported PERSISTENCE_BACKEND: {self.persistence_backend}")
        if self.storage_backend not in {"firebase", "local"}:
            raise RuntimeError(f"Unsupported STORAGE_BACKEND: {self.storage_backend}")

        if self.env == "production":
            if self.persistence_backend != "firestore":
                raise RuntimeError(
                    "Production/Cloud Run requires PERSISTENCE_BACKEND=firestore; SQLite fallback is forbidden in production."
                )
            if self.storage_backend != "firebase":
                raise RuntimeError(
                    "Production/Cloud Run requires STORAGE_BACKEND=firebase; local disk storage is forbidden in production."
                )
            if not self.firebase_project_id or not self.firebase_storage_bucket:
                raise RuntimeError(
                    "Production requires FIREBASE_PROJECT_ID and FIREBASE_STORAGE_BUCKET."
                )
            if self.auth_secret == _DEV_SECRET_FALLBACK or len(self.auth_secret) < 32:
                raise RuntimeError("TRACE_AUTH_SECRET must be set to a strong 32+ char secret in production.")


settings = Settings()
if settings.persistence_backend == "sqlite":
    settings.db_path.parent.mkdir(parents=True, exist_ok=True)
if settings.storage_backend == "local":
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
