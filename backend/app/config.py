from pathlib import Path
from pydantic import BaseModel
import os
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings(BaseModel):
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()
    gemini_embedding_model: str = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001").strip()
    gemini_multimodal_embedding_model: str = os.getenv(
        "GEMINI_MULTIMODAL_EMBEDDING_MODEL", "gemini-embedding-2"
    ).strip()

    supabase_url: str = os.getenv("SUPABASE_URL", "").strip()
    supabase_anon_key: str = os.getenv("SUPABASE_ANON_KEY", "").strip()
    supabase_service_role_key: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    supabase_storage_bucket: str = os.getenv("SUPABASE_STORAGE_BUCKET", "trace-private-evidence").strip()

    auth_secret: str = os.getenv("TRACE_AUTH_SECRET", "trace-dev-secret-change-in-production-32bytes").strip()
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

    @property
    def ai_mode(self) -> str:
        return "gemini_live" if bool(self.gemini_api_key) else "limited_local"

    @property
    def storage_mode(self) -> str:
        return "supabase" if (self.supabase_url and self.supabase_service_role_key) else "local"


settings = Settings()
settings.db_path.parent.mkdir(parents=True, exist_ok=True)
settings.upload_dir.mkdir(parents=True, exist_ok=True)
