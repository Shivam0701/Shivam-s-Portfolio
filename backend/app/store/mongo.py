"""MongoDB storage (MongoDB Atlas or self-hosted)."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

from bson import Binary, ObjectId
from bson.errors import InvalidId
from pymongo import ASCENDING, MongoClient

from ..config import get_settings
from . import Chunk

log = logging.getLogger("portfolio.mongo")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _oid(doc_id: str) -> ObjectId | None:
    try:
        return ObjectId(doc_id)
    except (InvalidId, TypeError):
        return None


def _iso(d: datetime | None) -> str | None:
    if d is None:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.isoformat()


class MongoStore:
    kind = "mongodb"

    def __init__(self, client: MongoClient | None = None, db_name: str | None = None):
        s = get_settings()
        self.client = client or MongoClient(s.mongodb_uri, tz_aware=True, serverSelectionTimeoutMS=8000, appname="shivam-portfolio")
        name = db_name or s.mongodb_db
        try:
            self.db = self.client.get_default_database(default=name)
        except Exception:  # URI without a database path and some mocks
            self.db = self.client[name]
        self.content = self.db["content_sections"]
        self.docs = self.db["knowledge_docs"]
        self.chunks = self.db["knowledge_chunks"]
        self.events = self.db["chat_events"]
        self.files = self.db["files"]

    def init(self) -> None:
        self.events.create_index([("created_at", ASCENDING)])
        self.chunks.create_index([("ref", ASCENDING)])
        log.info("MongoDB ready (database %s)", self.db.name)

    def ping(self) -> None:
        self.client.admin.command("ping")

    # content
    def content_rows(self) -> dict[str, Any]:
        return {d["_id"]: d["data"] for d in self.content.find({})}

    def put_section(self, key: str, data: Any) -> None:
        self.content.replace_one({"_id": key}, {"_id": key, "data": data, "updated_at": _now()}, upsert=True)

    def has_content(self) -> bool:
        return self.content.find_one({}, {"_id": 1}) is not None

    # knowledge documents
    @staticmethod
    def _doc_out(d: dict) -> dict:
        return {"id": str(d["_id"]), "title": d["title"], "body": d["body"], "updated_at": _iso(d.get("updated_at"))}

    def list_docs(self) -> list[dict]:
        return [self._doc_out(d) for d in self.docs.find({}).sort("updated_at", -1)]

    def create_doc(self, title: str, body: str) -> dict:
        doc = {"title": title, "body": body, "created_at": _now(), "updated_at": _now()}
        doc["_id"] = self.docs.insert_one(doc).inserted_id
        return self._doc_out(doc)

    def update_doc(self, doc_id: str, title: str, body: str) -> dict | None:
        oid = _oid(doc_id)
        if oid is None:
            return None
        self.docs.update_one({"_id": oid}, {"$set": {"title": title, "body": body, "updated_at": _now()}})
        d = self.docs.find_one({"_id": oid})
        return self._doc_out(d) if d else None

    def delete_doc(self, doc_id: str) -> None:
        oid = _oid(doc_id)
        if oid is not None:
            self.docs.delete_one({"_id": oid})

    # chunks
    def replace_chunks(self, rows: list[dict]) -> None:
        self.chunks.delete_many({})
        if rows:
            self.chunks.insert_many([{**r, "created_at": _now()} for r in rows])

    def load_chunks(self) -> list[Chunk]:
        return [Chunk(str(c["_id"]), c["title"], c["text"], c.get("embedding")) for c in self.chunks.find({})]

    def chunk_counts(self) -> tuple[int, int]:
        return self.chunks.count_documents({}), self.chunks.count_documents({"embedding": {"$ne": None}})

    def vector_search(self, qvec: list[float], k: int) -> dict[str, float] | None:
        # The knowledge base is small (hundreds of chunks), so cosine similarity in Python is fast
        # and avoids requiring an Atlas Vector Search index.
        return None

    # analytics
    def add_event(self, event: dict) -> None:
        self.events.insert_one({**event, "created_at": _now()})

    def events_since(self, since: datetime) -> list[dict]:
        out = []
        for e in self.events.find({"created_at": {"$gte": since}}).sort("created_at", -1):
            e.pop("_id", None)
            if e["created_at"].tzinfo is None:
                e["created_at"] = e["created_at"].replace(tzinfo=timezone.utc)
            out.append(e)
        return out

    # resume (a single document, well under MongoDB's 16 MB limit)
    def get_resume(self) -> dict | None:
        d = self.files.find_one({"_id": "resume"})
        if not d:
            return None
        return {
            "filename": d["filename"],
            "content_type": d.get("content_type", "application/pdf"),
            "data": bytes(d["data"]),
            "size": d["size"],
            "uploaded_at": d["uploaded_at"],
        }

    def put_resume(self, filename: str, data: bytes) -> None:
        self.files.replace_one(
            {"_id": "resume"},
            {"_id": "resume", "filename": filename, "content_type": "application/pdf", "data": Binary(data), "size": len(data), "uploaded_at": _now()},
            upsert=True,
        )

    def delete_resume(self) -> None:
        self.files.delete_one({"_id": "resume"})
