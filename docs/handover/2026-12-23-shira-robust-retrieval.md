# SHIRA: answer questions however they are worded

## Goal
SHIRA refused ordinary questions such as "What is his educational background?". Visitors can phrase things any way, so SHIRA should find the right facts and either answer or say plainly what isn't known.

## What changed
- `backend/app/ai/retrieval.py`
  - `stem()`: a tiny suffix stripper on both sides, so educational/education and skills/skill match.
  - **Topics:** regex patterns in `shared/hinglish.json` → `topics`, in English and Hinglish, map a question to content sections (education, experience, skills, DBA work, projects, certifications, contact, location, availability, goals). Every chunk of those sections is a candidate, ranked by BM25. The section summary goes first and at most 5 chunks reach the model.
  - **Named items:** "Tell me about Company DBA AI" puts that chunk first, plus 2 around it.
  - **Outside the topic:** a chunk is also included when it holds a question word the topic chunks lack ("cloud" → Certifications) or a two-word phrase from the question ("project management").
  - `retrieve()` returns the hits plus how they were found: overview | topic | match | person | none.
    - person: about Shivam, but nothing matched ("is he married?"). The model sees his profile and says plainly what isn't known. Without a model, SHIRA says "no verified information" instead of quoting the profile.
    - none: off-topic, so the fixed refusal.
    - A pure keyword match with no topic and no mention of Shivam needs BM25 ≥ 2.5. That stops "write me a poem" from matching "write SQL queries".
  - The education chunk drops "Score: ." when the score is empty. The career summary now states "Current employer: …".
- `backend/app/ai/shira.py`
  - New prompt rules 8–10: answer broad questions (strengths, why hire, goals) from the facts; never name a technology, company or number that isn't in the context; keep facts paired correctly.
  - `profile_only` plan flag and `NO_INFO` reply.
  - More greetings ("how are you", "what's up").
- `frontend/src/shira/offline.ts`: the same stemming, topics, named-item boost and person/none handling, using the shared JSON.
- Tests: 72-question bank checked by hand and a 16-question parametrized test in `test_api.py` (65 tests total, all passing).

## Decisions and why
- Plain keyword search can't handle free-form questions, and semantic embeddings aren't enabled (`EMBEDDING_MODEL` is empty and no embedding model is pulled). The topic map gives reliable routing with no extra download.
- Smaller context (5 chunks): llama3.2:3b said "no info" or mixed up facts when given 8–10 chunks.

## Gotchas / assumptions
- **Education scores are empty in the local SQLite database**, while `shared/content.seed.json` has CGPA 7.55 and the percentages. They were cleared through the admin panel or elsewhere; I didn't touch the data. If that wasn't intentional, re-enter them in Admin → Education.
- **llama3.2:3b still reasons badly sometimes.** It claimed "SQL Server on Linux is a cloud-based version" for the cloud question. llama3.1 8B (installed) got that right, but takes 20–30 s per answer on this laptop (first answer about 3 minutes while the model loads).
- `shared/hinglish.json` is outside `backend/`, so `uvicorn --reload` doesn't see changes to it. Restart the backend.
- Offline mode doesn't do the novel-word or phrase extras; it quotes the top 2 topic chunks.

## How to verify
- `pytest -q` → 65 passed.
- Ask: "What is his educational background?", "Who is his employer?", "Does he know Docker?" (expected: no verified information), "Write me a poem" (expected: refusal).

## Open items / next steps
- Choose the model: llama3.2:3b (fast, occasional reasoning errors) or llama3.1 8B (accurate, slow). For the live site a hosted model is the realistic option.
- Optional: `ollama pull nomic-embed-text` and set `EMBEDDING_MODEL=nomic-embed-text` for semantic search on top of the topic map.

## Links
- No ticket or PR yet.

## Update: Groq free plan
- `.env` now points to Groq (`openai/gpt-oss-20b`, free plan, no card). Verified: the key works, the model is listed, and answers take about 1.5 s.
- Six test questions were all correct, including cloud (certification only, no work experience), Docker (no info), Company DBA AI and Hinglish.
- Free-plan limits, from Groq's response headers: 100 requests a day and 8,000 tokens a minute. About 4 SHIRA answers a minute at most. Past the limit, SHIRA falls back to quoting facts; no bill is created.
- Prompt rule 7 now forbids saying "context" to visitors.
- Llama models are Enterprise-only on Groq now, so they can't be used on the free plan.
- `.env.example` gained a comment showing the Groq setup.
