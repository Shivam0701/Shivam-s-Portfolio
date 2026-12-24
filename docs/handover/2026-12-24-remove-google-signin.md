# Google sign-in removed from the admin

## Goal
The owner asked to remove the Google sign-in option completely. The admin now uses only username and password.

## What changed
- Backend:
  - Removed `POST /api/admin/google`, `google_login_enabled()` and `verify_google_credential()`.
  - Removed the `google_client_id` and `admin_emails` settings and the `google-auth` dependency.
  - `GET /api/admin/auth-config` now returns only `{"password": bool}`.
  - The startup warning mentions only `ADMIN_USERNAME`/`ADMIN_PASSWORD`.
- Frontend: deleted `GoogleButton.tsx`, the Google button and its disabled hint on the login page, `loginWithGoogle`, the Google fields of `AuthConfig`, and the related CSS.
- Tests: replaced the three Google tests with `test_auth_config` (password only) and `test_google_sign_in_is_removed` (the endpoint returns 404/405). 63 passed.
- Docs and config: Google lines removed from `.env.example`, the owner's `.env` (they were empty), `render.yaml`, `README.md`, `docs/DEPLOYMENT.md`, `PROJECT-NOTE.md` and `COMMANDS.md`.

## Decisions and why
- Removed outright, not just hidden. The owner prefers fewer ways in, and dead code would still ship.
- Kept "Google OAuth" in `shared/content.seed.json`. It describes a project Shivam built, not this site's login.

## Gotchas/assumptions
- Settings use `extra="ignore"`, so a host that still has `GOOGLE_CLIENT_ID`/`ADMIN_EMAILS` set will not fail. The values are simply unused and can be deleted from Render.
- Render reinstalls requirements on the next deploy, so `google-auth` disappears from the image.

## How to verify
- `cd backend && .\.venv\Scripts\python -m pytest -q` → 63 passed.
- `cd frontend && npx tsc -b && npm run build`.
- Open `/admin`. It shows only the Username/Password form.

## Open items/next steps
- Push. Render and Vercel redeploy automatically.
- Custom domain `shivamraj.shiraai.in` (GoDaddy CNAME → Vercel), then add it to `CORS_ORIGINS` on Render.

## Links
- [MongoDB, Google admin sign-in, single .env](2026-12-23-mongodb-google-login-env.md): where Google sign-in was added.

## Update: "Night shift" removed from visible text
- `frontend/src/Portfolio.tsx`: the hero eyebrow now shows only the location (was "New Delhi, India · Night shift").
- `frontend/src/world/stations/Workstation.tsx`: the terminal prompt is now `shivam@portfolio` (was `shivam@nightshift`).
- `README.md`: the 3D world is described as a "dark server-room set".
- Why: "Night shift" was the internal name of the design theme. Shown to visitors, it read as a claim that Shivam works night shifts, which he never stated. The owner also didn't like it. The internal theme name in `tokens.css` comments stays; visitors never see it.

## Update: SHIRA chat placeholder removed
- `frontend/src/shira/ShiraExperience.tsx`: removed the input placeholder "Ask about Shivam — English ya Hinglish me…", as the owner asked. The input keeps its `aria-label` ("Your question for SHIRA"), so screen readers still announce it.
