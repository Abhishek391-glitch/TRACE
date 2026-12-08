from typing import Optional
from ..config import settings
from .base import TraceStore
from .firestore_store import FirestoreTraceStore
from .sqlite_store import SqliteTraceStore

_STORE: Optional[TraceStore] = None


def get_store(force_recreate: bool = False) -> TraceStore:
    global _STORE
    if _STORE is not None and not force_recreate:
        return _STORE
    settings.validate_runtime()
    if settings.persistence_backend == "firestore":
        _STORE = FirestoreTraceStore()
    else:
        _STORE = SqliteTraceStore()
    return _STORE
