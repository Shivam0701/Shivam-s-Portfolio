"""Admin authentication (bcrypt + short-lived JWT), rate limiting and request helpers."""

from __future__ import annotations

import hashlib
import hmac
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import get_settings

_bearer = HTTPBearer(auto_error=False)
# A valid bcrypt hash of a random string, compared against when the username is wrong,
# so response timing doesn't reveal whether the username exists.
_DUMMY_HASH = bcrypt.hashpw(b"not-a-real-password", bcrypt.gensalt()).decode()


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=12)).decode()


MIN_PROD_PASSWORD = 12


def password_login_enabled() -> bool:
    s = get_settings()
    if s.admin_password_hash:
        return True
    if not s.admin_password:
        return False
    # A short password is refused in production rather than silently accepted.
    return not (s.is_production and len(s.admin_password) < MIN_PROD_PASSWORD)


def _digest(value: str) -> bytes:
    return hashlib.sha256(value.encode()).digest()


def verify_credentials(username: str, password: str) -> bool:
    s = get_settings()
    if not password_login_enabled():
        return False
    user_ok = hmac.compare_digest(_digest(username), _digest(s.admin_username))
    if s.admin_password_hash:
        stored = s.admin_password_hash if user_ok else _DUMMY_HASH
        try:
            pw_ok = bcrypt.checkpw(password.encode(), stored.encode())
        except ValueError:
            return False
    else:
        # Constant-time comparison of fixed-length digests: timing reveals neither content nor length.
        pw_ok = hmac.compare_digest(_digest(password), _digest(s.admin_password))
    return user_ok and pw_ok


def google_login_enabled() -> bool:
    s = get_settings()
    return bool(s.google_client_id and s.admin_email_list)


def verify_google_credential(credential: str) -> str | None:
    """Verify a Google Identity Services ID token. Returns the email if it belongs to an allowed admin."""
    s = get_settings()
    if not google_login_enabled():
        return None
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token

    try:
        # Checks signature (Google's public keys), expiry, audience (our client ID) and issuer.
        info = id_token.verify_oauth2_token(credential, google_requests.Request(), s.google_client_id)
    except ValueError:
        return None
    if info.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        return None
    email = str(info.get("email", "")).lower()
    if not info.get("email_verified") or email not in s.admin_email_list:
        return None
    return email


def create_token(username: str) -> tuple[str, datetime]:
    s = get_settings()
    exp = datetime.now(timezone.utc) + timedelta(minutes=s.jwt_expire_minutes)
    token = jwt.encode({"sub": username, "exp": exp, "iat": datetime.now(timezone.utc), "scope": "admin"}, s.jwt_secret, algorithm="HS256")
    return token, exp


def require_admin(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> str:
    if creds is None or creds.scheme.lower() != "bearer":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated", headers={"WWW-Authenticate": "Bearer"})
    try:
        payload = jwt.decode(creds.credentials, get_settings().jwt_secret, algorithms=["HS256"], options={"require": ["exp", "sub"]})
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired") from None
    except jwt.InvalidTokenError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token") from None
    if payload.get("scope") != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Forbidden")
    return str(payload["sub"])


def client_ip(request: Request) -> str:
    if get_settings().trust_proxy:
        fwd = request.headers.get("x-forwarded-for")
        if fwd:
            return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def session_hash(session_id: str) -> str:
    return hmac.new(get_settings().jwt_secret.encode(), session_id.encode(), hashlib.sha256).hexdigest()[:24]


class RateLimiter:
    """Sliding-window limiter kept in process memory.

    Good enough for a single instance. With several instances, move this to Redis.
    """

    def __init__(self, limit: int, window_seconds: float = 60.0):
        self.limit = limit
        self.window = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > self.window:
                q.popleft()
            if len(q) >= self.limit:
                return False
            q.append(now)
            if len(self._hits) > 10000:  # bound memory
                for k in [k for k, v in self._hits.items() if not v][:5000]:
                    del self._hits[k]
            return True
