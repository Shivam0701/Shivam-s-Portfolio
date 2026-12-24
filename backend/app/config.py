"""Application settings, read from environment variables and the project-root .env file."""

from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent


def _default_seed_path() -> str:
    for candidate in (REPO_DIR / "shared" / "content.seed.json", BACKEND_DIR / "shared" / "content.seed.json"):
        if candidate.exists():
            return str(candidate)
    return str(REPO_DIR / "shared" / "content.seed.json")


class Settings(BaseSettings):
    # One .env at the project root holds every setting. Real environment variables (set by your host) win over it.
    model_config = SettingsConfigDict(env_file=REPO_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    environment: str = "development"  # development | production

    # Database — MongoDB when MONGODB_URI is set (e.g. MongoDB Atlas).
    mongodb_uri: str = ""
    mongodb_db: str = "portfolio"
    # Otherwise SQL: SQLite file for local development (zero setup), or PostgreSQL via DATABASE_URL.
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'data' / 'portfolio.db').as_posix()}"

    # Comma-separated list of allowed browser origins.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"
    trust_proxy: bool = False  # honour X-Forwarded-For (enable behind a known reverse proxy)

    # Admin authentication
    admin_username: str = "admin"
    admin_password: str = ""  # plain password from .env / host env vars; change it there to change the login
    admin_password_hash: str = ""  # optional alternative: bcrypt hash (scripts/hash_password.py); used if set
    # Google sign-in for the admin dashboard (optional): OAuth client ID + the Google accounts allowed in.
    google_client_id: str = ""
    admin_emails: str = ""  # comma separated, e.g. you@gmail.com
    jwt_secret: str = ""
    jwt_expire_minutes: int = 120

    # LLM — any OpenAI-compatible server: Ollama, vLLM, llama.cpp server, LM Studio, TGI…
    llm_provider: str = "openai_compatible"  # openai_compatible | none
    llm_base_url: str = "http://127.0.0.1:11434/v1"
    llm_model: str = "qwen2.5:3b-instruct"
    llm_api_key: str = ""
    llm_timeout_seconds: float = 60.0
    llm_max_tokens: int = 400
    llm_temperature: float = 0.2

    # Embeddings (optional). Empty model → lexical (BM25) retrieval only.
    embedding_model: str = ""
    embedding_base_url: str = ""  # defaults to llm_base_url
    embedding_api_key: str = ""
    embedding_dim: int = 768

    # Voice (optional, see requirements-voice.txt)
    whisper_model: str = ""  # e.g. base.en — empty disables server speech-to-text
    whisper_device: str = "cpu"
    whisper_compute_type: str = "int8"
    piper_model_path: str = ""  # path to a Piper .onnx voice — empty disables server text-to-speech

    # SHIRA behaviour
    chat_rate_limit_per_minute: int = 15
    store_chat_text: bool = True  # store visitor questions for analytics (disclose this in your privacy note)

    seed_path: str = Field(default_factory=_default_seed_path)

    @field_validator("database_url")
    @classmethod
    def _db_default(cls, v: str) -> str:
        # A blank DATABASE_URL= line in .env means "use the local SQLite file".
        return v.strip() or f"sqlite:///{(BACKEND_DIR / 'data' / 'portfolio.db').as_posix()}"

    @field_validator("environment")
    @classmethod
    def _env(cls, v: str) -> str:
        v = v.lower().strip()
        if v not in {"development", "production"}:
            raise ValueError("ENVIRONMENT must be 'development' or 'production'")
        return v

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def admin_email_list(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith(("postgresql", "postgres"))

    @property
    def sqlalchemy_url(self) -> str:
        url = self.database_url
        # Hosted providers (Neon, Render, Heroku) hand out postgres:// URLs; use the psycopg 3 driver.
        if url.startswith("postgres://"):
            url = "postgresql+psycopg://" + url[len("postgres://") :]
        elif url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://") :]
        return url


_dev_secret = secrets.token_urlsafe(48)


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    if not s.jwt_secret:
        if s.is_production:
            raise RuntimeError("JWT_SECRET must be set in production.")
        # Development only: a random per-process secret (admin sessions end on restart).
        s.jwt_secret = _dev_secret
    if s.is_production and len(s.jwt_secret) < 32:
        raise RuntimeError("JWT_SECRET must be at least 32 characters.")
    return s
