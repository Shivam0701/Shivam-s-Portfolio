# SHIRA: accent picker and Hinglish replies

## Goal
Let visitors choose SHIRA's voice accent (Indian, American, British) and talk in Hinglish (Hindi typed in Roman letters), with SHIRA replying in Hinglish.

## What changed
- `shared/hinglish.json`: Hinglish markers, Hinglish → English retrieval synonyms and fixed Hinglish replies. The backend and the website's offline mode share it.
- `backend/app/ai/language.py`: Hinglish detection (2+ Hindi function words, or 1 in a very short question; any Devanagari text), language resolution, and the Hinglish system-prompt instruction, including a fixed "don't know" sentence.
- `backend/app/ai/shira.py` and `retrieval.py`, plus the `language` field (`auto | en | hinglish`) on `POST /api/shira/chat`. The `meta` event now includes `lang`.
- Frontend:
  - `speech.ts`: accent-based voice selection; speech recognition uses the accent's locale.
  - `offline.ts`: Hinglish support.
  - `ShiraExperience.tsx`: an "Accent · Language" panel with a Test voice button. Preferences are saved in localStorage.
- Tests: Hinglish detection and replies (27 passing).

## Decisions and why
- Replies are in Roman-script Hinglish, not Devanagari. That is how the user types, and Indian or English voices read it acceptably.
- Browser voices depend on the visitor's device. The panel says honestly when the chosen accent isn't installed. A Hindi (hi-IN) voice is the fallback for the Indian accent.
- The accent picker is hidden when server TTS (Piper) is on, because there is one server voice for everyone.

## Gotchas / assumptions
- llama3.2:3b writes passable Hinglish with occasional grammar slips; qwen2.5 is expected to be better (not yet tested here).
- Questions written in Devanagari are detected, but retrieval matches English and Roman words, so they may get the "no verified information" reply.
- The in-app test browser only has American voices (David, Mark, Zira), so Indian and British were verified as "not installed" fallbacks only.

## How to verify
- `pytest -q` → 27 passed.
- In SHIRA, ask "shivam abhi kaha kaam karta h": the reply comes in Hinglish.
- Open the Indian · Auto panel, switch the accent, and press Test voice.

## Open items / next steps
- Try Edge (Neerja) or Chrome (Google Hindi) on your machine to hear the Indian accent.
- Add Hinglish words to `shared/hinglish.json` if any common question isn't understood.

## Links
- No ticket or PR yet.

## Update: command cheat sheet
- Added `COMMANDS.md` at the project root: PowerShell commands for the daily run, first-time setup, Ollama models, resume upload and reseed, tests, build, security checks and port troubleshooting. `PROJECT-NOTE.md` links to it. Documentation only; no code changed.
- On request, `COMMANDS.md` now ends with the current local credentials, including the admin password. Because of that, `COMMANDS.md` was added to `.gitignore`; it is a personal local file and is not committed. `.env` remains the source of truth.
