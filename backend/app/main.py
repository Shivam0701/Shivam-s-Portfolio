"""FastAPI entrypoint for Shivam Raj's portfolio API and SHIRA."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from .ai.retrieval import ensure_index
from .config import get_settings
from .content import seed_if_empty
from .routers import admin, public, shira
from .security import google_login_enabled, password_login_enabled
from .store import get_store

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("portfolio")
settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    store = get_store()
    store.init()
    seed_if_empty()
    ensure_index()
    log.info("Storage: %s", store.kind)
    if settings.admin_password and not password_login_enabled():
        log.warning("ADMIN_PASSWORD is shorter than 12 characters, so password login is disabled in production.")
    if not password_login_enabled() and not google_login_enabled():
        log.warning("No admin sign-in configured. Set ADMIN_USERNAME/ADMIN_PASSWORD (or GOOGLE_CLIENT_ID + ADMIN_EMAILS) in .env.")
    yield


app = FastAPI(
    title="Shivam Raj — Portfolio API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
)

app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
    max_age=600,
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("X-Frame-Options", "DENY")
    if settings.is_production:
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if request.url.path.startswith("/api/admin"):
        response.headers["Cache-Control"] = "no-store"
    return response


app.include_router(public.router)
app.include_router(shira.router)
app.include_router(admin.router)


@app.get("/", include_in_schema=False)
def root():
    return {"service": "shivam-portfolio-api", "docs": None if settings.is_production else "/docs"}
