# SHIRA: answer "who is Shivam" and misspelled names

## Goal
SHIRA replied "I don't know" to "who is shovam" and also to "who is shivam".

## What changed
- `backend/app/ai/retrieval.py`:
  - `is_overview()` detects general questions about Shivam ("who is shivam", "tell me about him", "shivam kaun hai", "shivam ke baare me batao"). For these, `search()` returns the Profile, About Shivam and Career timeline facts.
  - `is_name()` and `fix_names()` handle misspellings of the name (edit distance up to 2: "shovam", "shivm").
- `backend/app/routers/shira.py`: the question is name-corrected before search and before the model sees it. Analytics still store the original wording.
- `shared/hinglish.json`: new `person_names`, `person_refs` and `overview_words` lists, shared with the frontend.
- `frontend/src/shira/offline.ts`: the same overview and name rule in offline mode.
- Tests: `test_overview_questions_find_profile` (31 passing).

## Decisions and why
- **Root cause:** "who", "is", "shivam" and "about" are retrieval stopwords ("shivam" appears in every fact). Overview questions were left with no search terms, so nothing was found and SHIRA refused. "shovam" was simply an unknown word.
- Overview detection is deliberately strict: every word must be on the overview list or be the name. So "what are his skills" still goes through normal search, and "is Shivam good at cooking" still gets the honest "no information" reply.

## Gotchas / assumptions
- The fuzzy name match can also rewrite close words, e.g. "shiva" becomes "Shivam". That is acceptable on a portfolio about Shivam.
- The overview facts are picked by chunk title ("Profile", "About Shivam", "Career timeline"). If `content.py` renames these, update `OVERVIEW_TITLES`.

## How to verify
- `pytest -q` → 31 passed.
- Ask SHIRA "who is shovam": with llama3.2:3b it answers with Shivam's role, location and current job.

## Open items / next steps
- None.

## Links
- No ticket or PR yet.

## Update: casual words
- "Shivam kaun hai bhai" still got a refusal, because "bhai" wasn't in `overview_words`. Added casual filler words (bhai, bro, yaar, ye, kuch, na, toh, please, hey, info, details…) to `shared/hinglish.json`. Questions with a real topic word ("shivam ka salary kitna hai", "is Shivam good at cooking") still go through normal search.
- `shared/hinglish.json` sits outside `backend/`, so `uvicorn --reload` does not notice changes to it. Restart the backend after editing it.
- Verified with llama3.2:3b: "Shivam kaun hai bhai" now gets a Hinglish profile answer. The model sometimes uses the masculine form for itself ("deta hoon").
