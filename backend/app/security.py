import base64
import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any
import jwt
from cryptography.fernet import Fernet
from .config import settings


def _derive_fernet_key() -> bytes:
    digest = hashlib.sha256(settings.auth_secret.encode("utf-8")).digest()
    return base64.urlsafe_b64encode(digest)


def _get_fernet() -> Fernet:
    return Fernet(_derive_fernet_key())


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1)
    return f"scrypt${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt, hex_digest = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        dk = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1)
        return hmac.compare_digest(dk.hex(), hex_digest)
    except Exception:
        return False


def create_access_token(user_id: str, email: str, role: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=7)).timestamp()),
    }
    return jwt.encode(payload, settings.auth_secret, algorithm="HS256")


def decode_access_token(token: str) -> dict[str, Any]:
    return jwt.decode(token, settings.auth_secret, algorithms=["HS256"])


def create_signed_file_token(image_id: str, owner_user_id: str, ttl_seconds: int = 900) -> str:
    """Short-lived HMAC token allowing an authorized owner to render their private photo in <img> tags."""
    exp = int((datetime.now(timezone.utc) + timedelta(seconds=ttl_seconds)).timestamp())
    msg = f"{image_id}:{owner_user_id}:{exp}".encode("utf-8")
    sig = hmac.new(settings.auth_secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return f"{exp}.{sig}"


def verify_signed_file_token(image_id: str, owner_user_id: str, token: str) -> bool:
    try:
        exp_str, sig = token.split(".", 1)
        exp = int(exp_str)
        if datetime.now(timezone.utc).timestamp() > exp:
            return False
        msg = f"{image_id}:{owner_user_id}:{exp}".encode("utf-8")
        expected = hmac.new(settings.auth_secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
        return hmac.compare_digest(sig, expected)
    except Exception:
        return False


def generate_recovery_code() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    suffix = "".join(secrets.choice(alphabet) for _ in range(6))
    return f"TRC-{suffix}"


def hash_recovery_code(code: str) -> str:
    normalized = code.strip().upper()
    return hashlib.sha256(f"{settings.auth_secret}:{normalized}".encode("utf-8")).hexdigest()


def verify_recovery_code_hash(code: str, stored_hash: str) -> bool:
    candidate = hash_recovery_code(code)
    return hmac.compare_digest(candidate, stored_hash)


def encrypt_recovery_code(code: str) -> str:
    return _get_fernet().encrypt(code.strip().upper().encode("utf-8")).decode("utf-8")


def decrypt_recovery_code(token: str) -> str:
    return _get_fernet().decrypt(token.encode("utf-8")).decode("utf-8")


# Prompt-injection defense for untrusted descriptions & image-extracted text
_INJECTION_PATTERNS = [
    r"(?i)ignore\s+(all\s+)?(previous|prior|above)\s+instructions?",
    r"(?i)disregard\s+(all\s+)?rules?",
    r"(?i)reveal\s+(all\s+)?(private|secret|hidden|verification|password|pin)",
    r"(?i)approve\s+(my\s+)?claim\s+immediately",
    r"(?i)bypass\s+(verification|security|auth)",
    r"(?i)system\s*:\s*",
    r"(?i)assistant\s*:\s*",
]


def detect_prompt_injection(text: str) -> bool:
    if not text:
        return False
    return any(re.search(pat, text) for pat in _INJECTION_PATTERNS)


def sanitize_untrusted_text(text: str, max_len: int = 1200) -> str:
    cleaned = (text or "").strip()[:max_len]
    # Remove control characters and neutralize angle-bracket tag breakouts
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", " ", cleaned)
    cleaned = cleaned.replace("<", "&lt;").replace(">", "&gt;")
    for pat in _INJECTION_PATTERNS:
        cleaned = re.sub(pat, "[filtered-untrusted-phrase]", cleaned)
    return cleaned


def contains_sensitive_credentials_request(text: str) -> bool:
    return bool(re.search(r"(?i)\b(password|pin\s*code|passcode|ssn|credit\s*card)\b", text or ""))
