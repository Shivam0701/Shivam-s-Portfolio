"""SQL storage: SQLite for local development (zero setup), or PostgreSQL + pgvector via DATABASE_URL."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import delete, func, select, text

from ..config import get_settings
from ..db import SessionLocal, create_schema, engine
from ..models import ChatEvent, ContentSection, KnowledgeChunk, KnowledgeDoc, ResumeFile
from . import Chunk


def _aware(d: datetime | None) -> datetime | None:
    if d is not None and d.tzinfo is None:
        return d.replace(tzinfo=timezone.utc)  # SQLite drops tzinfo
    return d


def _doc_out(d: KnowledgeDoc) -> dict:
    u = _aware(d.updated_at)
    return {"id": str(d.id), "title": d.title, "body": d.body, "updated_at": u.isoformat() if u else None}


def _int(doc_id: str) -> int | None:
    try:
        return int(doc_id)
    except (TypeError, ValueError):
        return None


class SqlStore:
    def __init__(self) -> None:
        self.kind = "postgresql" if get_settings().is_postgres else "sqlite"

    def init(self) -> None:
        create_schema()

    def ping(self) -> None:
        with engine.connect() as c:
            c.execute(select(1))

    # content
    def content_rows(self) -> dict[str, Any]:
        with SessionLocal() as db:
            return {r.key: r.data for r in db.scalars(select(ContentSection))}

    def put_section(self, key: str, data: Any) -> None:
        with SessionLocal() as db:
            row = db.get(ContentSection, key)
            if row:
                row.data = data
            else:
                db.add(ContentSection(key=key, data=data))
            db.commit()

    def has_content(self) -> bool:
        with SessionLocal() as db:
            return db.scalar(select(ContentSection.key).limit(1)) is not None

    # knowledge documents
    def list_docs(self) -> list[dict]:
        with SessionLocal() as db:
            return [_doc_out(d) for d in db.scalars(select(KnowledgeDoc).order_by(KnowledgeDoc.updated_at.desc()))]

    def create_doc(self, title: str, body: str) -> dict:
        with SessionLocal() as db:
            doc = KnowledgeDoc(title=title, body=body)
            db.add(doc)
            db.commit()
            return _doc_out(doc)

    def update_doc(self, doc_id: str, title: str, body: str) -> dict | None:
        i = _int(doc_id)
        with SessionLocal() as db:
            doc = db.get(KnowledgeDoc, i) if i is not None else None
            if not doc:
                return None
            doc.title, doc.body = title, body
            db.commit()
            return _doc_out(doc)

    def delete_doc(self, doc_id: str) -> None:
        i = _int(doc_id)
        if i is None:
            return
        with SessionLocal() as db:
            db.execute(delete(KnowledgeDoc).where(KnowledgeDoc.id == i))
            db.commit()

    # chunks
    def replace_chunks(self, rows: list[dict]) -> None:
        with SessionLocal() as db:
            db.execute(delete(KnowledgeChunk))
            db.add_all(KnowledgeChunk(**r) for r in rows)
            db.commit()

    def load_chunks(self) -> list[Chunk]:
        with SessionLocal() as db:
            return [Chunk(str(c.id), c.title, c.text, c.embedding) for c in db.scalars(select(KnowledgeChunk))]

    def chunk_counts(self) -> tuple[int, int]:
        with SessionLocal() as db:
            total = db.scalar(select(func.count(KnowledgeChunk.id))) or 0
            embedded = db.scalar(select(func.count(KnowledgeChunk.id)).where(KnowledgeChunk.embedding.is_not(None))) or 0
            return total, embedded

    def vector_search(self, qvec: list[float], k: int) -> dict[str, float] | None:
        if self.kind != "postgresql":
            return None  # caller computes cosine similarity in Python
        literal = "[" + ",".join(f"{x:.6f}" for x in qvec) + "]"
        with SessionLocal() as db:
            rows = db.execute(
                text(
                    "SELECT id, 1 - (embedding <=> CAST(:q AS vector)) AS sim FROM knowledge_chunks "
                    "WHERE embedding IS NOT NULL ORDER BY embedding <=> CAST(:q AS vector) LIMIT :k"
                ),
                {"q": literal, "k": k},
            ).all()
        return {str(r.id): float(r.sim) for r in rows}

    # analytics
    def add_event(self, event: dict) -> None:
        with SessionLocal() as db:
            db.add(ChatEvent(**event))
            db.commit()

    def events_since(self, since: datetime) -> list[dict]:
        with SessionLocal() as db:
            rows = db.scalars(select(ChatEvent).where(ChatEvent.created_at >= since).order_by(ChatEvent.created_at.desc())).all()
            return [
                {
                    "created_at": _aware(e.created_at),
                    "session_hash": e.session_hash,
                    "question": e.question,
                    "mode": e.mode,
                    "input_mode": e.input_mode,
                    "latency_ms": e.latency_ms,
                    "answer_chars": e.answer_chars,
                    "sources": e.sources or [],
                }
                for e in rows
            ]

    # resume
    def get_resume(self) -> dict | None:
        with SessionLocal() as db:
            f = db.scalar(select(ResumeFile).limit(1))
            if not f:
                return None
            return {"filename": f.filename, "content_type": f.content_type, "data": f.data, "size": f.size, "uploaded_at": _aware(f.uploaded_at)}

    def put_resume(self, filename: str, data: bytes) -> None:
        with SessionLocal() as db:
            db.execute(delete(ResumeFile))
            db.add(ResumeFile(id=1, filename=filename, content_type="application/pdf", data=data, size=len(data)))
            db.commit()

    def delete_resume(self) -> None:
        with SessionLocal() as db:
            db.execute(delete(ResumeFile))
            db.commit()
