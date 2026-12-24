# SHIRA no longer says Shivam is still studying

## Goal
Asked "shivam konsi degree pdha hai", SHIRA answered that he is still doing his B.Tech and "plans to graduate in 2026". He graduated in 2026 and now works.

## What changed
- `backend/app/ai/shira.py`:
  - The system message now includes today's date.
  - New rule 11: a period that ended before today, or is marked completed/Graduated, is finished. Only Present/ongoing/in-progress is current.
- `backend/app/ai/retrieval.py`:
  - New `period_state(period)`: returns "completed", "ongoing" or "" for a period string.
  - Education chunks now read e.g. "(Aug 2022 – Jul 2026, completed)".
  - `ensure_index()` now rebuilds on every startup when no embedding model is configured, so the stored chunk text never goes stale.
- `backend/tests/test_api.py`: `test_period_state_marks_finished_and_current_periods`. 64 passed in total.

## Decisions and why
- Root cause: the model has no idea what today's date is, so "Jul 2026" looked like the future to it, even though the data said "Graduated 2026". Giving it the date and an explicit marker fixes it for every dated entry, not only this one.
- Rebuilding on startup costs nothing here (25 chunks, BM25, no embeddings). With embeddings configured it still only builds when empty, to avoid embedding calls on every boot.

## Gotchas/assumptions
- The "completed" marker is computed when the index is built (on startup or after an admin edit). A period that ends while the server keeps running is caught by the date in the prompt.
- The local `.env` points at the same Atlas database as production. Running locally rebuilt the shared index, which is harmless because it is the same content.
- The live education entry currently has an empty score (the seed had CGPA 7.55 / 10). This looks like an admin-panel edit; it was left as is.

## How to verify
- `cd backend && .\.venv\Scripts\python -m pytest -q` → 64 passed.
- Live, after the push: ask "shivam konsi degree pdha hai" and "Is Shivam still a student?". SHIRA should say he completed or graduated in 2026.

## Open items/next steps
- Push. Render redeploys and rebuilds the index.
- Re-enter the education scores in the live admin if they should show.

## Links
- [SHIRA answers questions however they are worded](2026-12-23-shira-robust-retrieval.md)
