# Immersive portfolio + SHIRA — initial build

## Goal
Build a production-ready, immersive 3D portfolio for Shivam Raj (Database Administrator), with SHIRA, a grounded AI assistant with a crystal avatar, an admin dashboard, and deployment documentation. Content must be truthful: no invented stats or exaggerated responsibilities.

## What changed
- `frontend/`: React 19 + Vite + R3F 3D world with 8 stations, a classic (non-3D) view, low-graphics and reduced-motion modes, SHIRA (avatar, SSE chat, browser/server voice, offline BM25 fallback), and an admin dashboard at `/admin`.
- `backend/`: FastAPI with public, SHIRA and admin routers; hybrid BM25 + pgvector retrieval; OpenAI-compatible LLM provider; optional Whisper/Piper voice; bcrypt + JWT admin auth; rate limits; analytics; pytest suite (10 tests).
- `shared/content.seed.json`: the verified content, used to seed the database and as the frontend's offline fallback.
- Deployment: `backend/Dockerfile`, `render.yaml`, `frontend/vercel.json`, `frontend/public/_redirects`, `.env.example` files, `.gitignore`, `.dockerignore`, `README.md`, `docs/DEPLOYMENT.md`.

## Decisions and why
- SQLite locally and Postgres + pgvector in production, behind one `EmbeddingType`, so the project needs zero setup locally.
- Any OpenAI-compatible LLM endpoint (Ollama, vLLM, llama.cpp), so it stays self-hostable. When the model is down, SHIRA quotes verified facts (extractive mode) instead of guessing.
- The 3D world stays mounted (hidden and paused) in classic view. Unmounting the Canvas races drei `<Html>` label roots in React 19 and throws `removeChild`.
- No `manualChunks` in the Vite config: forcing an r3f chunk pulled shared deps into it, so the 3D engine was preloaded on first paint.
- The admin token is kept in sessionStorage. No plaintext password exists anywhere; `hash_password.py` generates the bcrypt hash and the JWT secret.
- The phone number is left empty in the seed content to keep it private.

## Gotchas / assumptions
- The Desktop is OneDrive-redirected, so `node_modules` and `.venv` are synced by OneDrive.
- On Windows, edit files with Python using `PYTHONUTF8=1` and `newline=''`. cp1252 and CRLF previously corrupted files.
- The in-app browser pane is hidden, which throttles rAF; `gsap.ticker.lagSmoothing(0)` is required.
- The local `backend/.env` uses `llama3.2:3b` because qwen is not pulled. The dev admin password is in `backend/ADMIN_DEV_PASSWORD.local.txt` (gitignored).
- `frontend/public/resume/Shivam_Raj_Resume.pdf` contains the phone number and is public once deployed.

## How to verify
- `cd backend; .\.venv\Scripts\python -m pytest -q` → 10 passed.
- `cd frontend; npm run build` → succeeds; `npx tsc -b` is clean.
- Run the backend (`uvicorn app.main:app --port 8000`) and the frontend (`npm run dev`), then:
  - `/api/capabilities` reports the model.
  - Ask SHIRA an on-topic question and an off-topic one.
  - Sign in at `/admin`.
  - Switch between 3D and classic views; the console stays clean.

## Open items / next steps
- Pull `qwen2.5:3b-instruct` (and optionally `nomic-embed-text`) and update `LLM_MODEL`.
- Generate a real admin password hash.
- Replace the public resume PDF with a version without the phone number.
- Fill in The Scape Theory description through the admin dashboard.
- Make the first commit and push to GitHub, then deploy per `docs/DEPLOYMENT.md`: Neon, a model server, Render, Vercel, domain.
- Optional: server-side voice (Whisper/Piper) and a GLB avatar upgrade.

## Links
- No ticket or PR yet; the repository is not pushed.
