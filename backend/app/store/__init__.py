"""Storage layer. MongoDB when MONGODB_URI is set, otherwise SQL (SQLite locally, or PostgreSQL via DATABASE_URL).

Everything else in the app talks to `get_store()` and never to a database driver directly.
"""

from __future__ import annotations

import threading
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol


@dataclass
class Chunk:
    id: str
    title: str
    text: str
    embedding: list[float] | None


class Store(Protocol):
    kind: str

    def init(self) -> None: ...
    def ping(self) -> None: ...

    # content sections
    def content_rows(self) -> dict[str, Any]: ...
    def put_section(self, key: str, data: Any) -> None: ...
    def has_content(self) -> bool: ...

    # SHIRA knowledge documents written in the admin
    def list_docs(self) -> list[dict]: ...
    def create_doc(self, title: str, body: str) -> dict: ...
    def update_doc(self, doc_id: str, title: str, body: str) -> dict | None: ...
    def delete_doc(self, doc_id: str) -> None: ...

    # retrieval chunks
    def replace_chunks(self, rows: list[dict]) -> None: ...
    def load_chunks(self) -> list[Chunk]: ...
    def chunk_counts(self) -> tuple[int, int]: ...
    def vector_search(self, qvec: list[float], k: int) -> dict[str, float] | None: ...

    # analytics
    def add_event(self, event: dict) -> None: ...
    def events_since(self, since: datetime) -> list[dict]: ...

    # resume PDF
    def get_resume(self) -> dict | None: ...
    def put_resume(self, filename: str, data: bytes) -> None: ...
    def delete_resume(self) -> None: ...


_store: Store | None = None
_lock = threading.Lock()


def get_store() -> Store:
    global _store
    if _store is None:
        with _lock:
            if _store is None:
                from ..config import get_settings

                if get_settings().mongodb_uri:
                    from .mongo import MongoStore

                    _store = MongoStore()
                else:
                    from .sql import SqlStore

                    _store = SqlStore()
    return _store


def set_store(store: Store | None) -> None:
    """Swap the store (tests)."""
    global _store
    _store = store
