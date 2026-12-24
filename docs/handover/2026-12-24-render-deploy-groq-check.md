# Live on Render: Atlas access and a cold-start-tolerant Groq check

## Goal
Get the backend running on Render's free plan, and stop SHIRA falling back to facts-only answers right after the server wakes up.

## What changed
- `backend/app/ai/providers.py` `OpenAICompatibleLLM.healthy()`:
  - The timeout is now 8 s (was 3 s), with one retry.
  - A success is cached for 60 s and a failure for only 5 s (both were 30 s).
- The deploy itself was done by the owner in the Render dashboard:
  - A Web Service (Docker, `backend/Dockerfile`, root context, Singapore, Free). The Blueprint asked for a card, so the Web Service route was used.
  - Env vars as in `render.yaml`.
  - Atlas Network Access: `0.0.0.0/0`.

## Decisions and why
- A free Render instance (0.1 CPU) that just woke can take more than 3 s for its first TLS handshake to Groq. The failed check was then cached for 30 s, so the first visitors after a wake-up got the "model isn't reachable" fallback. Caching failures briefly and allowing 8 s fixes that without making a truly-down model slow to detect.
- `0.0.0.0/0` on Atlas: Render's free plan has no fixed outbound IP. Access is protected by the database user's password and TLS.

## Gotchas/assumptions
- Atlas rejects IPs that are not allowlisted with a confusing `SSL handshake failed … TLSV1_ALERT_INTERNAL_ERROR` error, not "access denied".
- The backend URL is `https://shivam-s-portfolio-458x.onrender.com`. The Vercel `VITE_API_URL` points there; it is baked in at build time, so redeploy Vercel after changing it.

## How to verify
- `curl https://shivam-s-portfolio-458x.onrender.com/api/health` → `{"status":"ok"}`.
- Let the service sleep (15 min idle), open the site, and ask "who is shivam". It should be a model answer, without the "Model unavailable" note.
- `cd backend && .\.venv\Scripts\python -m pytest -q` → 65 passed.

## Open items/next steps
- Push this change. Render auto-deploys it.
- Set `CORS_ORIGINS` on Render to the Vercel URL. Set the Health Check Path `/api/health`.
- Upload the CV and re-enter any admin edits on the live admin.
- Google sign-in later.

## Links
- [README and deployment guide describe Groq](2026-12-24-docs-groq-update.md)
