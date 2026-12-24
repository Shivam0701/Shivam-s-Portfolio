"""Inference providers behind small interfaces, so the backend can switch between
Ollama, vLLM, llama.cpp, LM Studio or a hosted OpenAI-compatible API by configuration alone."""

from __future__ import annotations

import json
import logging
import time
from collections.abc import AsyncIterator
from typing import Protocol

import httpx

from ..config import get_settings

log = logging.getLogger("portfolio.ai")


class LLM(Protocol):
    name: str

    async def stream(self, messages: list[dict]) -> AsyncIterator[str]: ...

    async def healthy(self) -> bool: ...


class Embedder(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]] | None: ...


class OpenAICompatibleLLM:
    """Streams /chat/completions from any OpenAI-compatible server."""

    def __init__(self, base_url: str, model: str, api_key: str, timeout: float, max_tokens: int, temperature: float):
        self.base_url = base_url.rstrip("/")
        self.name = model
        self.headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        self.timeout = timeout
        self.max_tokens = max_tokens
        self.temperature = temperature
        self._health: tuple[float, bool] = (0.0, False)

    async def stream(self, messages: list[dict]) -> AsyncIterator[str]:
        body = {
            "model": self.name,
            "messages": messages,
            "stream": True,
            "temperature": self.temperature,
            "max_tokens": self.max_tokens,
        }
        timeout = httpx.Timeout(self.timeout, connect=5.0)
        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream("POST", f"{self.base_url}/chat/completions", json=body, headers=self.headers) as res:
                res.raise_for_status()
                async for line in res.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        break
                    try:
                        delta = json.loads(data)["choices"][0].get("delta", {}).get("content")
                    except (json.JSONDecodeError, KeyError, IndexError):
                        continue
                    if delta:
                        yield delta

    async def healthy(self) -> bool:
        checked, ok = self._health
        # Remember a success for a minute, a failure only briefly: a host that just woke up
        # (free tiers sleep) can be slow on its first outbound TLS handshake.
        if time.monotonic() - checked < (60 if ok else 5):
            return ok
        for attempt in range(2):
            try:
                async with httpx.AsyncClient(timeout=8.0) as client:
                    res = await client.get(f"{self.base_url}/models", headers=self.headers)
                    ok = res.status_code == 200
            except httpx.HTTPError:
                ok = False
            if ok:
                break
        self._health = (time.monotonic(), ok)
        return ok


class NoLLM:
    name = ""

    async def stream(self, messages: list[dict]) -> AsyncIterator[str]:
        raise RuntimeError("No LLM configured")
        yield ""  # pragma: no cover

    async def healthy(self) -> bool:
        return False


class OpenAICompatibleEmbedder:
    def __init__(self, base_url: str, model: str, api_key: str, dim: int):
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        self.dim = dim

    def embed(self, texts: list[str]) -> list[list[float]] | None:
        try:
            with httpx.Client(timeout=60.0) as client:
                res = client.post(f"{self.base_url}/embeddings", json={"model": self.model, "input": texts}, headers=self.headers)
                res.raise_for_status()
                vectors = [d["embedding"] for d in sorted(res.json()["data"], key=lambda d: d["index"])]
        except (httpx.HTTPError, KeyError, ValueError) as e:
            log.warning("Embedding request failed (%s); using lexical retrieval only.", e)
            return None
        if vectors and len(vectors[0]) != self.dim:
            log.warning("Embedding model returned %d dims but EMBEDDING_DIM=%d; ignoring embeddings.", len(vectors[0]), self.dim)
            return None
        return vectors


class NoEmbedder:
    def embed(self, texts: list[str]) -> None:
        return None


_llm: LLM | None = None
_embedder: Embedder | None = None


def get_llm() -> LLM:
    global _llm
    if _llm is None:
        s = get_settings()
        if s.llm_provider == "openai_compatible" and s.llm_base_url and s.llm_model:
            _llm = OpenAICompatibleLLM(s.llm_base_url, s.llm_model, s.llm_api_key, s.llm_timeout_seconds, s.llm_max_tokens, s.llm_temperature)
        else:
            _llm = NoLLM()
    return _llm


def get_embedder() -> Embedder:
    global _embedder
    if _embedder is None:
        s = get_settings()
        if s.embedding_model:
            _embedder = OpenAICompatibleEmbedder(s.embedding_base_url or s.llm_base_url, s.embedding_model, s.embedding_api_key or s.llm_api_key, s.embedding_dim)
        else:
            _embedder = NoEmbedder()
    return _embedder
