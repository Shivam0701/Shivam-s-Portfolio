from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Body, Depends, File, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, ValidationError

from ..ai.retrieval import rebuild_index
from ..config import get_settings
from ..content import get_content, load_seed, save_section
from ..schemas import SECTION_KEYS, KnowledgeDocIn, LoginRequest
from ..security import (
    RateLimiter,
    client_ip,
    create_token,
    google_login_enabled,
    password_login_enabled,
    require_admin,
    verify_credentials,
    verify_google_credential,
)
from ..store import get_store

router = APIRouter(prefix="/api/admin", tags=["admin"])
login_limiter = RateLimiter(5, 60)
MAX_RESUME_BYTES = 5 * 1024 * 1024


class GoogleLogin(BaseModel):
    credential: str = Field(min_length=20, max_length=4096)


def _session(sub: str) -> dict:
    token, exp = create_token(sub)
    return {"token": token, "expires_at": exp.isoformat()}


# ── Auth ─────────────────────────────────────────────────────


@router.get("/auth-config")
def auth_config():
    """Which sign-in methods the login page should offer. The Google client ID is public by design."""
    s = get_settings()
    missing = [name for name, value in (("GOOGLE_CLIENT_ID", s.google_client_id), ("ADMIN_EMAILS", s.admin_emails.strip())) if not value]
    return {
        "password": password_login_enabled(),
        "google_client_id": s.google_client_id if google_login_enabled() else None,
        # Setup hint for the login page; production only says "not configured" to avoid describing its setup.
        "google_missing": (missing if not s.is_production else ["config"]) if missing else [],
    }


@router.post("/login")
def login(body: LoginRequest, request: Request):
    if not login_limiter.allow(client_ip(request)):
        raise HTTPException(429, "Too many attempts. Try again in a minute.")
    if not verify_credentials(body.username, body.password):
        raise HTTPException(401, "Invalid username or password")
    return _session(body.username)


@router.post("/google")
async def google_login(body: GoogleLogin, request: Request):
    if not google_login_enabled():
        raise HTTPException(404, "Google sign-in is not configured")
    if not login_limiter.allow(client_ip(request)):
        raise HTTPException(429, "Too many attempts. Try again in a minute.")
    email = await run_in_threadpool(verify_google_credential, body.credential)
    if not email:
        raise HTTPException(403, "This Google account is not allowed to manage the site")
    return _session(email)


@router.get("/me")
def me(user: str = Depends(require_admin)):
    return {"username": user}


# ── Content ──────────────────────────────────────────────────


@router.get("/content")
def read_content(_: str = Depends(require_admin)):
    return get_content()


@router.put("/content/{section}")
def update_section(section: str, background: BackgroundTasks, payload: dict | list = Body(...), _: str = Depends(require_admin)):
    if section not in SECTION_KEYS:
        raise HTTPException(404, "Unknown section")
    try:
        data = save_section(section, payload)
    except ValidationError as e:
        raise HTTPException(422, [{"loc": err["loc"], "msg": err["msg"]} for err in e.errors()]) from None
    background.add_task(rebuild_index)  # keep SHIRA's knowledge in step with the site
    return {"section": section, "data": data}


@router.post("/content/{section}/reset")
def reset_section(section: str, background: BackgroundTasks, _: str = Depends(require_admin)):
    if section not in SECTION_KEYS:
        raise HTTPException(404, "Unknown section")
    data = save_section(section, load_seed()[section])
    background.add_task(rebuild_index)
    return {"section": section, "data": data}


# ── Knowledge base ───────────────────────────────────────────


@router.get("/knowledge")
def list_docs(_: str = Depends(require_admin)):
    store = get_store()
    chunks, embedded = store.chunk_counts()
    return {"docs": store.list_docs(), "chunks": chunks, "embedded": embedded}


@router.post("/knowledge", status_code=201)
def create_doc(body: KnowledgeDocIn, background: BackgroundTasks, _: str = Depends(require_admin)):
    doc = get_store().create_doc(body.title, body.body)
    background.add_task(rebuild_index)
    return doc


@router.put("/knowledge/{doc_id}")
def update_doc(doc_id: str, body: KnowledgeDocIn, background: BackgroundTasks, _: str = Depends(require_admin)):
    doc = get_store().update_doc(doc_id, body.title, body.body)
    if not doc:
        raise HTTPException(404, "Not found")
    background.add_task(rebuild_index)
    return doc


@router.delete("/knowledge/{doc_id}", status_code=204)
def delete_doc(doc_id: str, background: BackgroundTasks, _: str = Depends(require_admin)):
    get_store().delete_doc(doc_id)
    background.add_task(rebuild_index)


@router.post("/knowledge/reindex")
def reindex(_: str = Depends(require_admin)):
    return {"chunks": rebuild_index()}


# ── Resume ───────────────────────────────────────────────────


@router.get("/resume")
def resume_info(_: str = Depends(require_admin)):
    f = get_store().get_resume()
    return {
        "uploaded": bool(f),
        "filename": f["filename"] if f else None,
        "size": f["size"] if f else 0,
        "uploaded_at": f["uploaded_at"].isoformat() if f else None,
    }


@router.post("/resume")
async def upload_resume(file: UploadFile = File(...), _: str = Depends(require_admin)):
    data = await file.read(MAX_RESUME_BYTES + 1)
    if len(data) > MAX_RESUME_BYTES:
        raise HTTPException(413, "Resume must be 5 MB or smaller")
    if not data.startswith(b"%PDF-"):
        raise HTTPException(415, "Resume must be a PDF")
    name = (file.filename or "resume.pdf").rsplit("/", 1)[-1].rsplit("\\", 1)[-1][:150]
    await run_in_threadpool(get_store().put_resume, name, data)
    return {"uploaded": True, "filename": name, "size": len(data)}


@router.delete("/resume", status_code=204)
def delete_resume(_: str = Depends(require_admin)):
    get_store().delete_resume()


# ── Analytics ────────────────────────────────────────────────


@router.get("/analytics")
def analytics(days: int = 30, _: str = Depends(require_admin)):
    days = max(1, min(days, 365))
    now = datetime.now(timezone.utc)
    events = get_store().events_since(now - timedelta(days=days))

    per_day: Counter[str] = Counter()
    modes: Counter[str] = Counter()
    sources: Counter[str] = Counter()
    voice = 0
    for e in events:
        per_day[e["created_at"].date().isoformat()] += 1
        modes[e["mode"]] += 1
        sources.update(e.get("sources") or [])
        voice += e.get("input_mode") == "voice"
    timeline = [{"date": (now - timedelta(days=i)).date().isoformat(), "count": 0} for i in range(days - 1, -1, -1)]
    for t in timeline:
        t["count"] = per_day.get(t["date"], 0)
    latencies = sorted(e["latency_ms"] for e in events if e["mode"] == "llm")
    return {
        "days": days,
        "total": len(events),
        "sessions": len({e["session_hash"] for e in events}),
        "voice": voice,
        "modes": dict(modes),
        "median_latency_ms": latencies[len(latencies) // 2] if latencies else None,
        "timeline": timeline,
        "top_sources": sources.most_common(8),
        "recent": [
            {"at": e["created_at"].isoformat(), "question": e.get("question"), "mode": e["mode"], "latency_ms": e["latency_ms"], "input": e.get("input_mode", "text")}
            for e in events[:25]
        ],
    }
