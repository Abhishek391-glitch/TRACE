import base64
import json
import os
from typing import Any, Optional
from ..config import settings

_FIREBASE_APP = None


def _parse_service_account_info() -> Optional[dict[str, Any]]:
    raw = settings.firebase_service_account_json.strip()
    if not raw and settings.firebase_service_account_base64:
        raw = base64.b64decode(settings.firebase_service_account_base64.strip()).decode("utf-8").strip()
    if not raw:
        return None
    if (raw.startswith("'") and raw.endswith("'")) or (raw.startswith('"') and raw.endswith('"')):
        raw = raw[1:-1]
    info = json.loads(raw)
    if isinstance(info, dict) and isinstance(info.get("private_key"), str):
        info["private_key"] = info["private_key"].replace("\\n", "\n")
    return info


def get_firebase_app():
    global _FIREBASE_APP
    if _FIREBASE_APP is not None:
        return _FIREBASE_APP

    import firebase_admin
    from firebase_admin import credentials

    if firebase_admin._apps:
        _FIREBASE_APP = firebase_admin.get_app()
        return _FIREBASE_APP

    options: dict[str, Any] = {}
    if settings.firebase_project_id:
        options["projectId"] = settings.firebase_project_id
    if settings.firebase_storage_bucket:
        options["storageBucket"] = settings.firebase_storage_bucket

    sa_info = _parse_service_account_info()
    if sa_info:
        cred = credentials.Certificate(sa_info)
        _FIREBASE_APP = firebase_admin.initialize_app(cred, options or None)
    elif settings.google_application_credentials:
        cred = credentials.Certificate(settings.google_application_credentials)
        _FIREBASE_APP = firebase_admin.initialize_app(cred, options or None)
    else:
        if settings.is_vercel or os.getenv("VERCEL"):
            raise RuntimeError(
                "Vercel serverless requires FIREBASE_SERVICE_ACCOUNT_JSON (or FIREBASE_SERVICE_ACCOUNT_BASE64) "
                "because Vercel has no GCP metadata server for Application Default Credentials."
            )
        # Uses Application Default Credentials (e.g., Cloud Run attached service account)
        cred = credentials.ApplicationDefault()
        _FIREBASE_APP = firebase_admin.initialize_app(cred, options or None)

    return _FIREBASE_APP


def get_firestore_client():
    from firebase_admin import firestore
    app = get_firebase_app()
    return firestore.client(app=app)


def get_storage_bucket():
    from firebase_admin import storage
    app = get_firebase_app()
    return storage.bucket(name=settings.firebase_storage_bucket, app=app)


def verify_firebase_id_token(id_token: str) -> dict[str, Any]:
    from firebase_admin import auth
    app = get_firebase_app()
    return auth.verify_id_token(id_token, app=app)


def upload_private_object(object_path: str, data: bytes, mime_type: str) -> str:
    bucket = get_storage_bucket()
    blob = bucket.blob(object_path)
    blob.upload_from_string(data, content_type=mime_type)
    return f"gs://{bucket.name}/{object_path}"


def download_private_object(gs_uri: str) -> Optional[tuple[bytes, str]]:
    if not gs_uri.startswith("gs://"):
        return None
    without_scheme = gs_uri[5:]
    bucket_name, obj_path = without_scheme.split("/", 1)
    from firebase_admin import storage
    app = get_firebase_app()
    bucket = storage.bucket(name=bucket_name, app=app)
    blob = bucket.blob(obj_path)
    if not blob.exists():
        return None
    data = blob.download_as_bytes()
    return data, (blob.content_type or "application/octet-stream")
