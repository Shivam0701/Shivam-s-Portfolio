"""Optional self-hosted voice: faster-whisper (speech-to-text) and Piper (text-to-speech).

Both are lazy-loaded and only enabled when configured *and* installed
(pip install -r requirements-voice.txt). Otherwise the frontend uses the browser's
built-in Web Speech APIs instead.
"""

from __future__ import annotations

import importlib.util
import io
import logging
import os
import tempfile
import threading
import wave

from ..config import get_settings

log = logging.getLogger("portfolio.voice")
_lock = threading.Lock()
_whisper = None
_piper = None


def stt_available() -> bool:
    return bool(get_settings().whisper_model) and importlib.util.find_spec("faster_whisper") is not None


def tts_available() -> bool:
    path = get_settings().piper_model_path
    return bool(path) and os.path.exists(path) and importlib.util.find_spec("piper") is not None


def _get_whisper():
    global _whisper
    with _lock:
        if _whisper is None:
            from faster_whisper import WhisperModel

            s = get_settings()
            log.info("Loading Whisper model %s on %s", s.whisper_model, s.whisper_device)
            _whisper = WhisperModel(s.whisper_model, device=s.whisper_device, compute_type=s.whisper_compute_type)
    return _whisper


def transcribe(audio: bytes, suffix: str = ".webm") -> str:
    model = _get_whisper()
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
        f.write(audio)
        path = f.name
    try:
        segments, _ = model.transcribe(path, language="en", vad_filter=True, beam_size=1)
        return " ".join(seg.text.strip() for seg in segments).strip()
    finally:
        os.unlink(path)


def _get_piper():
    global _piper
    with _lock:
        if _piper is None:
            from piper import PiperVoice

            path = get_settings().piper_model_path
            log.info("Loading Piper voice %s", path)
            _piper = PiperVoice.load(path)
    return _piper


def synthesize(text: str) -> bytes:
    voice = _get_piper()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        if hasattr(voice, "synthesize_wav"):  # piper-tts >= 1.3
            voice.synthesize_wav(text, wav)
        else:  # older piper-tts
            voice.synthesize(text, wav)
    return buf.getvalue()
