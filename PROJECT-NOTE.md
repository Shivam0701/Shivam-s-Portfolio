# Project Note — Shivam Raj Portfolio + SHIRA

> Saari commands ek jagah: [COMMANDS.md](COMMANDS.md) (local file, GitHub pe nahi jaati kyunki usme password hai)

## Ye kya hai?
Ek 3D portfolio website hai. Visitor ek 3D room me ghoomkar Shivam ka experience, skills, projects wagairah dekh sakta hai.
Usme **SHIRA** naam ki AI assistant hai jo Shivam ke baare me sawaalon ka jawab deti hai, text ya voice me.
Saara content ek **Admin panel** se badla ja sakta hai, code chhune ki zarurat nahi.

---

## Architecture (kaun kisse baat karta hai)

```
  Visitor ka browser
        │
        ▼
┌─────────────────┐      ┌──────────────────┐      ┌──────────────┐
│  Website        │ ───▶ │  Backend (API)   │ ───▶ │  MongoDB     │
│  (frontend)     │      │  FastAPI/Python  │      │  (database)  │
│  3D + Admin     │      │                  │ ───▶ │  AI model    │
└─────────────────┘      └──────────────────┘      │  (Groq API)  │
                                                   └──────────────┘
```

- **Website (frontend):** jo dikhta hai. 3D world, SHIRA ka chehra, admin panel.
- **Backend (API):** beech ka dimaag. Content deta hai, login check karta hai, SHIRA ke jawab banata hai.
- **MongoDB:** saara data yahan save hota hai: content, resume, SHIRA ka knowledge, chat stats.
- **AI model (Groq API):** SHIRA ke jawab likhta hai. Facts hamesha tumhare data se aate hain, model sirf unhe achhe se bolta hai.

Backend band ho to bhi website chalti hai: wo `shared/content.seed.json` se content dikhati hai.

---

## Tech kya use hua

| Part | Tech | Kaam |
|---|---|---|
| Website | React + TypeScript + Vite | Pages aur UI |
| 3D | Three.js, React Three Fiber, Drei | 3D room aur objects |
| Animation | GSAP, Framer Motion | Camera movement, panels |
| State | Zustand | App ki current state yaad rakhna |
| Styling | Custom CSS (Tailwind nahi) | Design |
| Backend | Python FastAPI | API |
| Database | MongoDB (local me SQLite) | Data save |
| AI | Groq API, model `openai/gpt-oss-20b` (free plan) | SHIRA ke jawab |
| Login | Username/password + Google Sign-in, JWT | Admin security |

---

## Folder samjho

```
Shivam-Immersive-Portfolio/
├── .env               ← SAARI KEYS YAHAN (GitHub pe nahi jaati)
├── .env.example       ← .env ka template, har key samjhayi hui
├── frontend/          ← website (3D, SHIRA, admin)
├── backend/           ← API + database + AI logic
├── shared/            ← content.seed.json = default content
├── docs/              ← deployment guide aur notes
└── PROJECT-NOTE.md    ← yehi note
```

---

## Kaise chalayein (local)

Do terminal kholo (Kiro me `` Ctrl+` ``).

**Terminal 1: backend**
```powershell
cd backend; .\.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

**Terminal 2: website**
```powershell
cd frontend; npm run dev
```

Browser me kholo: **http://localhost:5173**
Admin: **http://localhost:5173/admin**

Band karna ho to dono terminal me `Ctrl+C`.

---

## `.env` me kya bharna hai

| Key | Kya daalna |
|---|---|
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Admin login. Jo likhoge wahi login hoga. |
| `JWT_SECRET` | Koi bhi lamba random text (40+ characters) |
| `MONGODB_URI` | MongoDB Atlas ka connection string (khali = local SQLite) |
| `GOOGLE_CLIENT_ID` | Google login ke liye (optional) |
| `ADMIN_EMAILS` | Kaunsi Gmail IDs admin me ja sakti hain |
| `LLM_MODEL` | SHIRA ka model, abhi `openai/gpt-oss-20b` (Groq) |

`.env` badalne ke baad **backend restart** karna zaroori hai.

---

## Admin panel me kya kar sakte ho
- Profile, experience, skills, projects, education, certifications, contact: sab edit karo aur **Save** dabao.
- **Resume file:** nayi PDF upload karo.
- **Knowledge base:** SHIRA ko extra jaankari do (sirf sach likhna).
- **Overview:** dekho kitne log SHIRA se baat kar rahe hain aur AI model online hai ya nahi.

---

## SHIRA jawab kaise deti hai (3 steps)
1. Sawaal aata hai, to backend Shivam ke data me se related hissa dhoondhta hai.
2. Wahi hissa AI model ko diya jaata hai, is instruction ke saath: "sirf isi se jawab do".
3. Data me jawab nahi hai to SHIRA saaf bolti hai "mujhe pata nahi". Shivam se alag topic pe sawaal ho to mana kar deti hai.

AI model band ho to bhi SHIRA kaam karti hai: data me se seedhe facts bata deti hai.

---

## SHIRA ki awaaz (accent) aur bhasha
SHIRA chat ke upar **"Indian · Auto"** button hai. Use dabao to settings khulti hain:

- **Accent:** Indian, American ya British awaaz. **Test voice** dabakar sun lo.
- **Reply in:**
  - **Auto:** jis bhasha me likhoge, usi me jawab. "shivam kaha kaam karta h" likhoge to Hinglish me jawab aayega.
  - **English:** hamesha English.
  - **Hinglish:** hamesha Hinglish (Hindi, English letters me).

Dhyan rahe:
- Awaaz visitor ke browser/device ki hoti hai. Indian voice install na ho to SHIRA saaf bata deti hai ("Indian voice not installed… using Zira").
  - **Edge** me Indian voice (Neerja) aksar milti hai.
  - **Chrome** me Hindi voice milti hai, wo bhi Indian accent me bolti hai.
  - Windows me add karna ho: Settings → Time & language → Speech → *Add voices* → **English (India)**.
- Hinglish ke words `shared/hinglish.json` me hain. Koi naya Hinglish word samajh na aaye to wahan add kar sakte ho.
- Groq ka free plan roz ki limit ke saath aata hai. Limit khatam hone pe SHIRA profile ke facts se jawab deti rehti hai.

---

## Live (internet pe) kaise daalein, short me
1. **MongoDB Atlas** pe free database banao, `MONGODB_URI` lo.
2. **Backend** ko Render pe daalo (Docker). `.env` wali keys Render ke dashboard me daalo.
3. **Website** ko Vercel pe daalo, Root folder `frontend` rakho, aur `VITE_API_URL` = backend ka live URL.
4. Apna domain jodo. HTTPS apne aap mil jata hai.

Detail me: `docs/DEPLOYMENT.md`

---

## Problem aaye to
- **"Port already in use":** server pehle se chal raha hai. Purana band karo ya seedha browser kholo.
- **Admin login fail:** `.env` me username/password check karo, phir backend restart karo.
- **SHIRA "offline" ya sirf facts bata rahi hai:** `.env` me `LLM_API_KEY` (Groq key) sahi hai ya nahi dekho, aur Groq console me aaj ki limit khatam to nahi hui.
- **Google button nahi dikh raha:** `GOOGLE_CLIENT_ID` aur `ADMIN_EMAILS` dono bharo, aur site `localhost:5173` pe kholo.
- **3D slow hai:** upar **LO** button dabao (low graphics), ya **Classic** view use karo.

**Yaad rakho:** `.env` kabhi GitHub pe ya kisi ko share mat karna.
