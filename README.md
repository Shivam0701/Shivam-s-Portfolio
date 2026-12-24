# Shivam Raj — Immersive Portfolio

An explorable 3D portfolio for **Shivam Raj, Database Administrator**, with **SHIRA**, a crystal-avatar
assistant that answers questions about Shivam's background using only verified portfolio data.

- **3D world** — a dark "night shift" set: a workstation (about), a server rack (experience), a skill constellation,
  project portals, an education archive, a certification wall, a resume press and a contact beacon.
- **Classic view** — the same content as a fast, accessible single page. It is used automatically when WebGL is unavailable,
  and visitors can switch to it at any time. Low-graphics mode, reduced-motion support and touch navigation are built in.
- **SHIRA** — text and voice chat, a procedurally sculpted crystal head with blinking, gaze, head motion, facial expressions
  (smile, raised and furrowed eyebrows), listening/thinking/speaking states and lip-sync. Answers are retrieval-augmented: SHIRA finds
  the relevant verified facts and a language model phrases the reply. Any OpenAI-compatible endpoint works; this setup uses
  Groq's hosted API (`openai/gpt-oss-20b`), and a local Ollama model is an alternative. When the model is down, SHIRA quotes verified
  facts instead of guessing.
- **Accent and language**: visitors pick an Indian, American or British voice and get replies in English or Hinglish
  (Hindi in Roman letters). Auto mode replies in whatever language the question was written in.
- **Admin dashboard** at `/admin` — edit every section, upload the resume PDF, manage SHIRA's knowledge base, and see chat analytics.

```
Shivam-Immersive-Portfolio/
├── frontend/              React 19 + TypeScript + Vite, Three.js / R3F / Drei, GSAP, Framer Motion, Zustand, custom CSS
│   ├── src/world/         3D scene, camera rig, stations
│   ├── src/shira/         avatar, speech engine, chat stream, offline retrieval
│   ├── src/admin/         admin dashboard
│   ├── src/ui/            HUD, panels, classic view, sections
│   └── public/resume/     static fallback resume PDF
├── backend/               FastAPI · MongoDB (SQLite fallback for local dev)
│   ├── app/ai/            LLM/embedding providers, hybrid retrieval, SHIRA answer logic, Whisper/Piper voice
│   ├── app/routers/       public, shira, admin APIs
│   ├── app/store/         storage: MongoDB, or SQLite/PostgreSQL
│   └── tests/             pytest suite
├── shared/content.seed.json   single source of verified content (seeds the DB; offline fallback for the site)
├── .env.example           every setting, explained (copy to .env)
├── docs/DEPLOYMENT.md     production deployment guide
└── render.yaml            optional Render blueprint for the API
```

## Settings: one `.env` file

All settings live in **one file at the project root: `.env`**. Use `.env.example` as the template with every key explained.
The backend and the website both read it. `.env` is git-ignored, so your keys never reach GitHub.

| Setting | What to put |
|---|---|
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Your admin login. Whatever is here is the login; edit and restart the backend to change it. Production needs 12+ characters. |
| `JWT_SECRET` | Any long random string (40+ characters) |
| `MONGODB_URI` | MongoDB Atlas connection string. Leave empty to use a local SQLite file. |
| `GOOGLE_CLIENT_ID`, `ADMIN_EMAILS` | Optional Google sign-in for the admin: the OAuth client ID plus the Gmail addresses allowed in |
| `CORS_ORIGINS` | Your website's address(es) |
| `VITE_API_URL` | The live API address (leave empty locally) |
| `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY` | SHIRA's model server |

## Run locally (Windows / PowerShell)

Requirements: Node.js 20+ (tested with 24), Python 3.11+ (tested with 3.12). Optional: a free [Groq](https://console.groq.com) API key for SHIRA's model.

**First time only**

```powershell
Copy-Item .env.example .env          # then open .env and fill in ADMIN_PASSWORD, JWT_SECRET (and MONGODB_URI if you have it)
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\pip install -r requirements-dev.txt
cd ..\frontend
npm install
```

**Every time**: two terminals.

```powershell
cd backend; .\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

```powershell
cd frontend; npm run dev
```

Open http://localhost:5173. The admin dashboard is at http://localhost:5173/admin.
On first start the backend creates the collections or tables, loads `shared/content.seed.json` and builds SHIRA's index by itself.
The site also works without the backend: it falls back to the seed file and SHIRA answers offline from the same data.

**Model for SHIRA (optional but recommended)**

Groq (hosted, free plan): create an API key at https://console.groq.com → *API Keys*, then set in `.env`:

```
LLM_PROVIDER=openai_compatible
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_MODEL=openai/gpt-oss-20b
LLM_API_KEY=<your Groq key>
```

The free plan has daily and per-minute limits (shown in your Groq console). When a limit is reached, SHIRA falls back to quoting
verified facts until it resets. To run a model on your own machine instead, install [Ollama](https://ollama.com), run
`ollama pull llama3.2:3b` and point `LLM_BASE_URL` at `http://localhost:11434/v1` with that model name.
Without any model SHIRA still works and answers by quoting verified facts.

**Google sign-in for the admin (optional)**

1. Google Cloud Console → APIs & Services → **OAuth consent screen**: set it up (External, add your email as a test user).
2. **Credentials → Create credentials → OAuth client ID** → Web application.
   Under *Authorized JavaScript origins* add `http://localhost:5173`, and later your live domain (e.g. `https://yourdomain.com`).
3. Put the client ID in `GOOGLE_CLIENT_ID` and your Gmail address in `ADMIN_EMAILS`, then restart the backend.
   The login page now shows "Sign in with Google". Only accounts listed in `ADMIN_EMAILS` get in.
   This method needs no client secret. If Google gives you one, don't put it anywhere in the project.

**Tests and production build**

```powershell
cd backend; .\.venv\Scripts\python -m pytest -q          # runs against both SQLite and MongoDB (in-memory)
cd ..\frontend; npm run build; npm run preview            # http://localhost:4173
```

## Editing content

- **Day to day:** sign in at `/admin`. Changes are validated on the server, saved to the database and re-indexed for SHIRA immediately.
- **Defaults:** `shared/content.seed.json` is the initial content and the offline fallback. `cd backend; .\.venv\Scripts\python scripts\init_db.py --reseed` overwrites the database with it.
- **Resume:** upload a PDF in *Admin → Resume file*. Until one is uploaded, the site serves `frontend/public/resume/Shivam_Raj_Resume.pdf`.

## Push to GitHub

```powershell
git add .
git commit -m "Initial portfolio"
git branch -M main
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

Before pushing, run `git status` and confirm `.env` and `*.db` files are not listed (`.env.example` is fine).

## Deploy

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): frontend on Vercel/Netlify, API on Render/Railway/Fly (Docker), database on MongoDB Atlas,
the model through Groq's API (or a self-hosted server), plus domains and HTTPS.

## Keyboard and easter eggs

`[` and `]` move between stations, `Esc` closes panels. There are a few things to find: try typing `select *`
anywhere in the 3D world, look for the rubber duck on the desk, or try a well-known cheat code.
