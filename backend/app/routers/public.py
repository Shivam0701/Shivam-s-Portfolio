from __future__ import annotations

from fastapi import APIRouter, HTTPException, Response
from fastapi.concurrency import run_in_threadpool

from ..ai import voice
from ..ai.providers import NoEmbedder, get_embedder, get_llm
from ..content import get_content
from ..store import get_store

router = APIRouter(prefix="/api", tags=["public"])


@router.get("/health")
async def health():
    await run_in_threadpool(get_store().ping)
    return {"status": "ok"}


@router.get("/capabilities")
async def capabilities():
    llm = get_llm()
    resume = await run_in_threadpool(get_store().get_resume)
    return {
        "llm": await llm.healthy(),
        "model": llm.name or None,
        "embeddings": not isinstance(get_embedder(), NoEmbedder),
        "stt": voice.stt_available(),
        "tts": voice.tts_available(),
        "resume": resume is not None,
    }


@router.get("/content")
def content(response: Response):
    response.headers["Cache-Control"] = "public, max-age=60"
    return get_content()


@router.get("/resume")
def resume(download: bool = False):
    file = get_store().get_resume()
    if not file:
        raise HTTPException(404, "No resume uploaded")
    disposition = "attachment" if download else "inline"
    safe_name = "".join(ch for ch in file["filename"] if ch.isalnum() or ch in "._- ") or "resume.pdf"
    return Response(
        content=file["data"],
        media_type=file["content_type"],
        headers={"Content-Disposition": f'{disposition}; filename="{safe_name}"', "Cache-Control": "public, max-age=300"},
    )
