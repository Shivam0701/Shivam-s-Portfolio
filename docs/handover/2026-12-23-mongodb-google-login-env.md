# MongoDB, Google admin sign-in, single .env, footer credit

## Goal
- Use MongoDB as the database.
- Add Google sign-in for the admin.
- Keep every key in one `.env` file.
- Make the admin login exactly what is written in `.env`, with no hashing step.
- Replace the "Built with…" footer with "Made by SHIRA AI" (https://shiraai.in).
- Review `.gitignore` and run a security check.

## What changed
- `backend/app/store/`: a new storage layer. `MongoStore` is used when `MONGODB_URI` is set; otherwise `SqlStore` (local SQLite, or Postgres via `DATABASE_URL`). Content, retrieval, all routers and `scripts/init_db.py` now go through `get_store()`.
- `backend/app/security.py`: plain `ADMIN_PASSWORD` login (constant-time compare). `ADMIN_PASSWORD_HASH` still works as an alternative. Google ID-token verification with an `ADMIN_EMAILS` allowlist.
- `backend/app/routers/admin.py`: new `GET /api/admin/auth-config` and `POST /api/admin/google`, both rate limited.
- `backend/app/config.py`: reads the project-root `.env`. New settings: `MONGODB_URI`, `MONGODB_DB`, `ADMIN_PASSWORD`, `GOOGLE_CLIENT_ID`, `ADMIN_EMAILS`. A blank `DATABASE_URL` means SQLite.
- Frontend: `frontend/src/admin/GoogleButton.tsx` (Google Identity Services); the login page shows whichever sign-in methods the API reports. The footer now reads "Made by SHIRA AI". Vite reads the root `.env` (`envDir`).
- `.env.example` at the root, with every key explained. The old `backend/.env*`, `frontend/.env.example` and `ADMIN_DEV_PASSWORD.local.txt` were removed; their values moved into the root `.env`.
- `.gitignore`: added credential-download patterns (`client_secret*.json`, `credentials*.json`, service accounts, `*.p12`, `*.pfx`).
- Updated: requirements (`pymongo`, `google-auth`, `requests`; dev: `mongomock`), `render.yaml`, README and DEPLOYMENT.

## Decisions and why
- SQLite is kept as a fallback, so local dev works before any Mongo key exists.
- Google sign-in uses Google Identity Services ID tokens. That needs only the client ID; no client secret is stored. The token's signature, audience, issuer, expiry and `email_verified` are checked, then the email must be in `ADMIN_EMAILS`.
- Semantic search on Mongo computes cosine similarity in Python. The corpus is small, so no Atlas Vector Search index is required.
- In production a password under 12 characters disables password login (with a log warning) instead of being accepted.

## Gotchas / assumptions
- For Google sign-in locally, open the site at `http://localhost:5173`, because that is the origin registered in Google Console.
- An Atlas password containing `@ : / ? # %` must be URL-encoded in `MONGODB_URI`.
- `VITE_*` values are public. Vite only exposes those to the bundle; other `.env` keys stay server-side (checked in the built files).
- Google sign-in is tested with a mocked Google verifier only. It has not been tried end-to-end against real Google, because no client ID was available.
- The Mongo store is tested with mongomock, not yet against a real Atlas cluster.

## How to verify
- `cd backend; .\.venv\Scripts\python -m pytest -q` → 24 passed (12 tests × SQLite and MongoDB).
- `cd frontend; npm run build` succeeds.
- Log in at `/admin` with `ADMIN_USERNAME` / `ADMIN_PASSWORD` from `.env`.
- Add `GOOGLE_CLIENT_ID` + `ADMIN_EMAILS`, restart → the Google button appears.
- Add `MONGODB_URI`, restart → the log shows `Storage: mongodb`.
- `npm audit --omit=dev` and `pip-audit -r backend/requirements.txt` both report no known vulnerabilities (2026-12-23).

## Open items / next steps
- Fill `MONGODB_URI`, `GOOGLE_CLIENT_ID` and `ADMIN_EMAILS` in `.env`, then test against real Atlas and Google.
- Pick a strong `ADMIN_PASSWORD` (12+ characters) before deploying.
- Optional hardening: a Content-Security-Policy on the frontend host, once the API domain is known.

## Links
- No ticket or PR yet.

## Update: Google option always visible
- The `/admin` login page now always shows "Sign in with Google". Until `GOOGLE_CLIENT_ID` and `ADMIN_EMAILS` are set, it is a disabled button with a hint naming the missing keys. After the keys are set and the backend restarted, the real Google button appears.
- `GET /api/admin/auth-config` now also returns `google_missing` (key names locally; just `["config"]` in production, so the live site doesn't describe its setup).
- Verified: the disabled state renders in the browser; 29 tests pass. Not verified: real Google sign-in, because there is no client ID yet.
