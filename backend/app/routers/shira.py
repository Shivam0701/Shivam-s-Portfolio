from __future__ import annotations

import json
import logging
import time

from fastapi import APIRouter, File, HTTPException, Request, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse

from ..ai import voice
from ..ai.language import resolve
from ..ai.retrieval import fix_names, retrieve
from ..ai.shira import answer_stream, plan_answer
from ..config import get_settings
from ..schemas import ChatRequest, SpeakRequest
from ..security import RateLimiter, client_ip, session_hash
from ..store import get_store

log = logging.getLogger("portfolio.shira")
router = APIRouter(prefix="/api/shira", tags=["shira"])
settings = get_settings()
chat_limiter = RateLimiter(settings.chat_rate_limit_per_minute)
voice_limiter = RateLimiter(max(10, settings.chat_rate_limit_per_minute * 2))

MAX_AUDIO_BYTES = 10 * 1024 * 1024


def _sse(payload: dict) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


@router.post("/chat")
async def chat(req: ChatRequest, request: Request):
    if not chat_limiter.allow(client_ip(request)):
        raise HTTPException(429, "Too many questions — please wait a moment.")

    started = time.perf_counter()
    asked = req.message.strip()
    question = fix_names(asked)
    hits, found = await run_in_threadpool(retrieve, question)
    lang = resolve(req.language, question)
    plan = plan_answer(question, hits, lang, profile_only=found == "person")
    history = [t.model_dump() for t in req.history]

    async def events():
        chars = 0
        mode = plan.mode
        sources = [h.title for h in plan.hits]
        try:
            async for kind, value in answer_stream(question, plan, history):
                if kind == "mode":
                    mode = value
                    yield _sse({"type": "meta", "mode": value, "lang": lang, "sources": sources if value in ("llm", "fallback") else []})
                else:
                    chars += len(value)
                    yield _sse({"type": "token", "text": value})
            yield _sse({"type": "done"})
        finally:
            event = {
                "session_hash": session_hash(req.session_id),
                "question": asked[:600] if settings.store_chat_text else None,
                "mode": mode,
                "input_mode": req.input_mode,
                "latency_ms": int((time.perf_counter() - started) * 1000),
                "answer_chars": chars,
                "sources": sources if mode in ("llm", "fallback") else [],
            }
            try:
                await run_in_threadpool(get_store().add_event, event)
            except Exception:  # analytics must never break a conversation
                log.exception("Could not record chat event")

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/transcribe")
async def transcribe(request: Request, audio: UploadFile = File(...)):
    if not voice.stt_available():
        raise HTTPException(503, "Server speech-to-text is not configured")
    if not voice_limiter.allow(client_ip(request)):
        raise HTTPException(429, "Too many requests")
    data = await audio.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Recording too long")
    suffix = ".ogg" if "ogg" in (audio.content_type or "") else ".mp4" if "mp4" in (audio.content_type or "") else ".webm"
    text = await run_in_threadpool(voice.transcribe, data, suffix)
    return {"text": text[:600]}


@router.post("/speak")
async def speak(req: SpeakRequest, request: Request):
    if not voice.tts_available():
        raise HTTPException(503, "Server text-to-speech is not configured")
    if not voice_limiter.allow(client_ip(request)):
        raise HTTPException(429, "Too many requests")
    wav = await run_in_threadpool(voice.synthesize, req.text)
    return Response(content=wav, media_type="audio/wav", headers={"Cache-Control": "no-store"})
