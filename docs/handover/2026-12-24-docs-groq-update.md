# README and deployment guide describe Groq, not a self-hosted model

## Goal
The owner asked to check the README for wrong information before pushing to GitHub. The docs still described SHIRA's model as a self-hosted Ollama/vLLM server. The project now uses Groq's hosted API.

## What changed
- `README.md`:
  - The SHIRA bullet now says answers come from retrieval plus a model through any OpenAI-compatible endpoint. This setup uses Groq `openai/gpt-oss-20b`, with Ollama as an alternative.
  - Added the new facial expressions to the SHIRA bullet.
  - The requirements line points to a free Groq key instead of Ollama.
  - "Model for SHIRA" now shows the four Groq `.env` lines. Ollama is kept as an option.
  - The reseed command now runs from `backend/` (the script lives in `backend/scripts/`).
  - The Deploy summary mentions Groq.
- `docs/DEPLOYMENT.md`:
  - The parts table and diagram now point to Groq.
  - Section 2 became "Model for SHIRA", with Groq as the recommended setup (variables table, limits, no embeddings). Self-hosting is kept as the alternative.
  - The security-checklist line about the model key is updated.

## Decisions and why
- The self-hosting instructions were kept, not deleted. They are still a valid option if Groq's free plan changes.
- The docs give no exact Groq limit numbers: they change, and the console shows the current ones. Locally the response headers showed 100 requests/day and 8,000 tokens/minute on 2026-12-23.

## Gotchas/assumptions
- Groq offers no embeddings endpoint, so `EMBEDDING_*` stay empty and SHIRA uses keyword retrieval (BM25 + topics).
- No code or settings changed. The docs only.

## How to verify
- Read `README.md` → "SHIRA" bullet and "Model for SHIRA"; read `docs/DEPLOYMENT.md` section 2.
- `grep -n "self-hosted" README.md docs/DEPLOYMENT.md`: it should only appear as the alternative.

## Open items/next steps
- Push to GitHub and deploy (Render + Vercel). Optionally ignore `.claude/` before pushing.

## Links
- [SHIRA facial expressions](2026-12-23-shira-expressions.md)
- [SHIRA answers questions however they are worded](2026-12-23-shira-robust-retrieval.md) (Groq switch)

## Update: cleanup before push
- `PROJECT-NOTE.md`: the Ollama/Qwen mentions (diagram, stack table, `LLM_MODEL` row, tips, troubleshooting) now describe Groq.
- Deleted `docs/avatar-looks/` (5 screenshots, ~0.5 MB). They were only for choosing a look; crystal was kept, and nothing references them.
- `.gitignore` now ignores `.claude/` (local preview config for Claude Code).
- Kept on purpose: `looks.ts` (in use by the avatar), the optional voice files (`voice.py`, `requirements-voice.txt`, documented), and the handover notes (org policy).

## Update: Render blueprint for the free plan and Groq
- `render.yaml`: `plan: free` (was `starter`, which is paid). `LLM_BASE_URL` and `LLM_MODEL` are preset to Groq. The embedding variables are removed, since Groq has no embeddings.
- The owner deploys the backend on Render (Blueprint) and the frontend on Vercel. After both are up, `CORS_ORIGINS` on Render must be set to the Vercel URL.
