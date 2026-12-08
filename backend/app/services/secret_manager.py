from typing import Optional


def load_secret_from_gcp(secret_id: str, project_id: str, version_id: str = "latest") -> Optional[str]:
    """
    Fetches a secret value from Google Cloud Secret Manager when running on Cloud Run
    or when USE_SECRET_MANAGER=true without already-mounted secret environment variables.
    """
    if not project_id or not secret_id:
        return None
    try:
        from google.cloud import secretmanager

        client = secretmanager.SecretManagerServiceClient()
        name = f"projects/{project_id}/secrets/{secret_id}/versions/{version_id}"
        response = client.access_secret_version(request={"name": name})
        return response.payload.data.decode("utf-8").strip()
    except Exception:
        return None
