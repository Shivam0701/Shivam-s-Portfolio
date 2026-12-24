# Deployment guide

The production setup has four independent parts. Each can be swapped out.

| Part | Recommended | Alternatives |
|---|---|---|
| Frontend (static) | Vercel | Netlify, Cloudflare Pages |
| API (FastAPI, Docker) | Render | Railway, Fly.io, any VPS |
| Database | MongoDB Atlas | Self-hosted MongoDB; or PostgreSQL + pgvector via `DATABASE_URL` |
| SHIRA's model | Groq API (hosted, free plan) | Self-hosted Ollama or vLLM, any OpenAI-compatible endpoint |

```
browser ──HTTPS──> frontend (CDN, static)
   │
   └──HTTPS──> api.yourdomain.com (FastAPI) ──TLS──> MongoDB Atlas
                         │
                         └──HTTPS + API key──> api.groq.com (or your own model server)
```

Nothing in production points at `localhost`: the frontend calls `VITE_API_URL`, and the API calls `LLM_BASE_URL` and `MONGODB_URI`.

Every setting is listed and explained in `.env.example` at the project root. Locally they live in `.env`; on a host you paste the same
`KEY=value` pairs into its environment-variables page. Never upload the `.env` file itself.

---

## 1. Database: MongoDB Atlas

1. Create a free cluster at https://www.mongodb.com/atlas (M0 is enough).
2. **Database Access** → add a database user with a strong password (role: *Read and write to any database*).
3. **Network Access** → allow your API host. On hosts without fixed outgoing IPs (such as Render's lower plans) use `0.0.0.0/0`;
   the strong user password is then the protection.
4. **Connect → Drivers** → copy the connection string and put it in `MONGODB_URI`, with your user's password filled in:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`.
   `MONGODB_DB` picks the database name (default `portfolio`). If the password contains `@ : / ? #` or `%`, URL-encode it.
5. Nothing else is required. On first start the API creates its collections and indexes, loads `shared/content.seed.json`,
   and builds SHIRA's index. To do it ahead of time (and store the resume) from your machine, put `MONGODB_URI` in `.env` and run:

   ```powershell
   cd backend
   .\.venv\Scripts\python scripts\init_db.py --resume ..\frontend\public\resume\Shivam_Raj_Resume.pdf
   ```

Collections: `content_sections`, `knowledge_docs`, `knowledge_chunks`, `chat_events`, `files` (the resume PDF).
Content is stored as validated documents, so there are no migrations to run.
SHIRA's semantic search compares embeddings in the API process. The knowledge base is small, so no Atlas Vector Search index is needed.

## 2. Model for SHIRA

SHIRA needs an OpenAI-compatible `/v1/chat/completions` endpoint (and optionally `/v1/embeddings`).

**Recommended: Groq (hosted, no server to run).** Create an API key at https://console.groq.com → *API Keys* and set these on the API host:

| Variable | Value |
|---|---|
| `LLM_PROVIDER` | `openai_compatible` |
| `LLM_BASE_URL` | `https://api.groq.com/openai/v1` |
| `LLM_MODEL` | `openai/gpt-oss-20b` |
| `LLM_API_KEY` | your Groq key |

The free plan has daily request and per-minute token limits; check the current numbers in the Groq console. When a limit is hit,
SHIRA quotes verified facts until it resets. Groq has no embeddings endpoint, so leave the `EMBEDDING_*` settings empty: SHIRA uses
keyword retrieval, which is enough for this knowledge base.

**Alternative: run your own model server.** Approximate hosting requirements:

| Model | Memory | Hardware | Speed |
|---|---|---|---|
| `qwen2.5:3b-instruct` (Q4, default) | ~3 GB RAM | 4 vCPU, 8 GB RAM VPS, no GPU | ~6–12 tokens/s on CPU, fine for short answers |
| `qwen2.5:7b-instruct` (Q4) | ~5.5 GB | GPU with 8 GB+ VRAM recommended | 40+ tokens/s on GPU |
| `nomic-embed-text` (optional) | ~0.3 GB | CPU | fast |
| Whisper `small` int8 (optional, STT) | ~1 GB | CPU (or GPU) | roughly real time on 4 vCPU |
| Piper voice (optional, TTS) | ~0.1 GB | CPU | faster than real time |

**Ollama on a VPS** (for example a 4 vCPU / 8 GB Linux VM)

```bash
curl -fsSL https://ollama.com/install.sh | sh
ollama pull qwen2.5:3b-instruct
ollama pull nomic-embed-text          # optional
```

Ollama has **no authentication**, so never expose port 11434 publicly. Put a reverse proxy with HTTPS and an
API-key check in front of it. Example `Caddyfile` (Caddy obtains the HTTPS certificate automatically):

```
llm.yourdomain.com {
    @authorized header Authorization "Bearer {env.LLM_API_KEY}"
    handle @authorized {
        reverse_proxy 127.0.0.1:11434
    }
    respond 401
}
```

Start Caddy with `LLM_API_KEY` set to a long random string (`openssl rand -hex 32`), and keep Ollama bound to 127.0.0.1.
Then set these on the API host: `LLM_BASE_URL=https://llm.yourdomain.com/v1`, `LLM_API_KEY=<same string>`.
For embeddings, set `EMBEDDING_BASE_URL` to the same URL and `EMBEDDING_API_KEY` to the same key.

**vLLM on a GPU machine.** Run `vllm serve Qwen/Qwen2.5-7B-Instruct --api-key <key>` and set `LLM_BASE_URL=https://…/v1`
and `LLM_MODEL=Qwen/Qwen2.5-7B-Instruct`.

**Without a model server.** Set `LLM_PROVIDER=none`. SHIRA then answers by quoting the most relevant verified facts.
It is less conversational but never wrong about the data.

The admin overview shows whether the model is reachable.

## 3. API: Render (Docker)

1. Push the repository to GitHub (see README).
2. On https://render.com choose **New → Blueprint** and select the repository. `render.yaml` defines the service.
   Or choose **New → Web Service**, runtime **Docker**, Dockerfile path `backend/Dockerfile`, and Docker context `.` (the repository root).
3. Set the environment variables in the dashboard:

   | Variable | Value |
   |---|---|
   | `ENVIRONMENT` | `production` |
   | `MONGODB_URI` | Atlas connection string |
   | `CORS_ORIGINS` | `https://yourdomain.com,https://www.yourdomain.com` (plus the `*.vercel.app` URL if you use it) |
   | `TRUST_PROXY` | `true` |
   | `ADMIN_USERNAME`, `ADMIN_PASSWORD` | your admin login (password 12+ characters) |
   | `GOOGLE_CLIENT_ID`, `ADMIN_EMAILS` | optional Google sign-in (see below) |
   | `JWT_SECRET` | 48+ random characters (the blueprint generates one) |
   | `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY` | from step 2 |
   | `EMBEDDING_MODEL`, `EMBEDDING_BASE_URL`, `EMBEDDING_API_KEY` | optional |

4. Deploy, then check `https://<service>.onrender.com/api/health` → `{"status":"ok"}` and `/api/capabilities`.

In production the API refuses to start without a strong `JWT_SECRET`, hides `/docs`, adds HSTS, and keeps the admin
password login disabled if `ADMIN_PASSWORD` is shorter than 12 characters.

**Other hosts.** Railway and Fly.io build the same Dockerfile (Docker context = repository root, Dockerfile path `backend/Dockerfile`).
On a plain VM: `docker build -f backend/Dockerfile -t portfolio-api .` then
`docker run -d --restart unless-stopped -p 8000:8000 --env-file .env portfolio-api`, behind Caddy or Nginx for HTTPS.

**Free-tier note.** Free Render instances sleep when idle. The first request then takes ~30–60 s and the frontend shows
seed content until the API wakes. Use a paid instance for a live portfolio.

**Server voice (optional).** Uncomment the voice lines in the Dockerfile, download a Whisper model (fetched automatically by name)
and a Piper `.onnx` voice into a persistent disk, and set `WHISPER_MODEL=small` and `PIPER_MODEL_PATH=/data/voices/en_US-…onnx`.
Without these, visitors' browsers handle speech recognition and synthesis. That works in Chrome, Edge and Safari. Firefox has no speech recognition, so it gets text chat plus spoken replies.

## 4. Frontend: Vercel

1. **New Project** → import the repository → **Root Directory: `frontend`**. `vercel.json` sets the build command, the output folder and the SPA rewrites.
2. Environment variable: `VITE_API_URL=https://api.yourdomain.com` (no trailing slash). It is baked in at build time, so redeploy after changing it.
   The build reads `../shared/content.seed.json`, so keep Vercel's default *Include files outside the root directory* setting on.
3. Deploy and open the site. The admin dashboard is at `/admin`.

**Netlify / Cloudflare Pages:** base directory `frontend`, build command `npm run build`, publish directory `frontend/dist`.
`public/_redirects` handles SPA routes.

## 5. Domain and HTTPS

1. Frontend: add `yourdomain.com` and `www.yourdomain.com` in Vercel → Domains, then create the DNS records Vercel shows (an A record or CNAME). HTTPS is automatic.
2. API: add the custom domain `api.yourdomain.com` in Render → Settings, then create the CNAME it shows. HTTPS is automatic.
3. Update `CORS_ORIGINS` on the API and `VITE_API_URL` on the frontend to the final domains, then redeploy both.
4. Google sign-in: in Google Cloud Console → Credentials → your OAuth client, add `https://yourdomain.com` (and `https://www.yourdomain.com`)
   to *Authorized JavaScript origins*. Publish the OAuth consent screen, or keep your Gmail address as a test user.

## 6. After the first deploy

- Sign in at `https://yourdomain.com/admin` and confirm the overview shows the model as online.
- Upload the resume PDF in *Resume file*. The copy in `frontend/public/resume/` is public, so remove details you don't want published (such as your phone number) before deploying it.
- Ask SHIRA a few questions, including ones it should decline, and check the answers.
- To change the admin password, edit `ADMIN_PASSWORD` in the host's environment variables and redeploy (locally: edit `.env` and restart).

## Security checklist

- [ ] No `.env`, `*.db` or `*.local.txt` files are committed (`git status` before every push).
- [ ] `ENVIRONMENT=production`, a strong `JWT_SECRET` (40+ characters) and an `ADMIN_PASSWORD` of 12+ characters, set only in the host's environment variables.
- [ ] If Google sign-in is on, `ADMIN_EMAILS` lists only your own account(s).
- [ ] `CORS_ORIGINS` lists only your domains.
- [ ] The model API key (Groq or your own server's) is set only in the host's environment variables. A self-hosted Ollama is never exposed directly.
- [ ] `VITE_*` variables contain no secrets (they are public).
- [ ] The MongoDB user has a strong password and only read/write access; Atlas network access is as narrow as your host allows.
- [ ] No `client_secret*.json` or other credential download is inside the project folder.
