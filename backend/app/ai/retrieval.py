"""Knowledge base: builds retrieval chunks from verified content and runs hybrid search
(BM25 lexical + pgvector / cosine semantic, fused with reciprocal rank fusion)."""

from __future__ import annotations

import logging
import math
import re
import threading
from dataclasses import dataclass
from datetime import date

from ..config import get_settings
from ..content import get_content
from ..store import get_store
from .language import lexicon
from .providers import get_embedder

log = logging.getLogger("portfolio.rag")


@dataclass
class Hit:
    id: str
    title: str
    text: str
    score: float


# ── Chunk construction ───────────────────────────────────────


_MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


def period_state(period: str, today: date | None = None) -> str:
    """'completed' when a period like 'Aug 2022 – Jul 2026' ended before today, 'ongoing' for '… – Present'."""
    end = re.split(r"\s[–—-]\s|\s(?:to|until)\s", period or "")[-1].strip().lower()
    if not end or end == (period or "").strip().lower() and "present" not in end:
        return ""
    if end.startswith(("present", "now", "current", "ongoing")):
        return "ongoing"
    m = re.search(r"(?:([a-z]{3})[a-z]*\.?\s+)?((?:19|20)\d{2})", end)
    if not m:
        return ""
    year, month = int(m.group(2)), _MONTHS.get(m.group(1) or "", 12)
    today = today or date.today()
    return "completed" if (year, month) < (today.year, today.month) else "ongoing"


def content_chunks(c: dict) -> list[tuple[str, str, str]]:
    """(ref, title, text) for each fact group in the structured content."""
    out: list[tuple[str, str, str]] = []
    p = c["profile"]
    out.append(("profile", "Profile", f"{p['name']} is based in {p['location']}. Headline: {p['headline']}. {p['summary']} {p['availability']}"))
    a = c["about"]
    out.append(("about", "About Shivam", " ".join(a["paragraphs"]) + " Current focus: " + ", ".join(a["focus"]) + "."))
    for e in c["experience"]:
        out.append(
            (
                f"exp:{e['id']}",
                f"Experience: {e['role']} at {e['company']}",
                f"{e['role']} at {e['company']} ({e['period']}{', current role' if e.get('current') else ''}). {e['summary']} "
                + " ".join(e["highlights"])
                + (f" Technologies: {', '.join(e['tech'])}." if e["tech"] else ""),
            )
        )
    roles = "; ".join(f"{e['role']} at {e['company']} ({e['period']})" for e in c["experience"])
    current = next((e for e in c["experience"] if e.get("current")), None)
    employer = f" Current employer: {current['company']}, where he works as {current['role']}." if current else ""
    out.append(("exp:summary", "Career timeline", f"Shivam's professional experience: {roles}.{employer}"))
    for g in c["skills"]:
        out.append((f"skills:{g['id']}", f"Skills: {g['category']}", f"{g['category']} skills: {', '.join(g['items'])}."))
    for pr in c["projects"]:
        status = {"complete": "Complete", "in-progress": "In progress", "details-pending": "Details not yet published"}[pr["status"]]
        body = f"Project {pr['title']} ({status}{', ' + pr['period'] if pr.get('period') else ''}): {pr['tagline']} {pr['description']} " + " ".join(pr["highlights"])
        if pr["tech"]:
            body += f" Built with {', '.join(pr['tech'])}."
        out.append((f"project:{pr['id']}", f"Project: {pr['title']}", body))
    out.append(("projects:list", "Projects overview", "Shivam's portfolio projects: " + ", ".join(pr["title"] for pr in c["projects"]) + "."))
    for ed in c["education"]:
        state = period_state(ed["period"])
        out.append(
            (
                f"edu:{ed['id']}",
                f"Education: {ed['degree']}",
                f"{ed['degree']} at {ed['institution']}, {ed['location']} ({ed['period']}{', ' + state if state else ''})."
                + (f" Score: {ed['score']}." if ed.get("score") else "")
                + (f" {' '.join(ed['details'])}" if ed["details"] else ""),
            )
        )
    certs = "; ".join(f"{x['title']} from {x['issuer']}{' (' + x['period'] + ')' if x.get('period') else ''}" for x in c["certifications"])
    out.append(("certs", "Certifications", f"Shivam's certifications and training: {certs}."))
    ct = c["contact"]
    contact = f"Contact Shivam by email at {ct['email']}"
    if ct.get("linkedin"):
        contact += f", on LinkedIn ({ct['linkedin']})"
    if ct.get("github"):
        contact += f", or GitHub ({ct['github']})"
    out.append(("contact", "Contact", contact + f". {ct['note']}"))
    for i, note in enumerate(c["shira"].get("knowledgeNotes", [])):
        out.append((f"note:{i}", "Note", note))
    return out


def split_text(body: str, size: int = 900) -> list[str]:
    paras = [p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()]
    chunks, cur = [], ""
    for p in paras:
        if len(cur) + len(p) + 1 <= size:
            cur = f"{cur}\n{p}".strip()
        else:
            if cur:
                chunks.append(cur)
            while len(p) > size:
                cut = p.rfind(". ", 0, size)
                cut = cut + 1 if cut > size // 2 else size
                chunks.append(p[:cut].strip())
                p = p[cut:].strip()
            cur = p
    if cur:
        chunks.append(cur)
    return chunks


_lock = threading.Lock()
_index_version = 0


def rebuild_index() -> int:
    """Recreate all chunks (and embeddings when configured). Called after every content change."""
    global _index_version
    store = get_store()
    with _lock:
        rows: list[tuple[str, str, str, str]] = [("content", r, t, x) for r, t, x in content_chunks(get_content())]
        for doc in store.list_docs():
            for i, part in enumerate(split_text(doc["body"])):
                rows.append(("doc", f"doc:{doc['id']}:{i}", doc["title"], part))

        vectors = get_embedder().embed([f"{t}\n{x}" for _, _, t, x in rows]) if rows else None
        store.replace_chunks(
            [
                {"source": source, "ref": ref, "title": title, "text": body, "embedding": vectors[i] if vectors else None}
                for i, (source, ref, title, body) in enumerate(rows)
            ]
        )
        _index_version += 1
        _cache.clear()
        log.info("Knowledge index rebuilt: %d chunks (%s)", len(rows), "with embeddings" if vectors else "lexical only")
        return len(rows)


def ensure_index() -> None:
    """Build the index on startup. Without embeddings a rebuild is cheap, so always do it: the chunk text
    depends on the code (wording, "completed"/"ongoing" markers) and would otherwise stay stale in the DB."""
    if get_store().chunk_counts()[0] == 0 or not get_settings().embedding_model:
        rebuild_index()


# ── Search ───────────────────────────────────────────────────

STOP = set(
    "a an the is are was were be been being of to in on for and or with what which who whom how does do did has have "
    "had his her he she it its about tell me can could would you your shivam shivam's raj please give list any some "
    "there that this from at as by into than then also much many more most".split()
)
SYNONYMS = {
    "study": ["education", "degree", "university"],
    "studied": ["education", "degree", "university"],
    "college": ["university", "education"],
    "school": ["education", "intermediate", "matriculation"],
    "graduate": ["graduated", "education", "degree"],
    "job": ["experience", "role", "administrator"],
    "work": ["experience", "role", "administrator"],
    "works": ["experience", "role"],
    "working": ["experience", "role"],
    "employer": ["company", "experience"],
    "company": ["experience"],
    "internship": ["intern"],
    "certificate": ["certifications"],
    "certificates": ["certifications"],
    "certified": ["certifications"],
    "courses": ["certifications", "training"],
    "ha": ["availability", "always", "log", "shipping"],
    "hadr": ["availability", "always", "log", "shipping"],
    "dr": ["disaster", "recovery"],
    "email": ["contact"],
    "reach": ["contact", "email", "linkedin"],
    "hire": ["contact", "opportunities"],
    "grade": ["cgpa", "score"],
    "marks": ["cgpa", "score"],
    "gpa": ["cgpa"],
    "ai": ["llm", "rag"],
    "mssql": ["sql", "server"],
}


def _synonyms() -> dict[str, list[str]]:
    # English synonyms plus Hinglish → English (e.g. "kaam" → work, experience), so Hinglish questions find English facts.
    if "synonyms" not in _cache:
        merged = {k: list(v) for k, v in SYNONYMS.items()}
        for k, v in lexicon()["synonyms"].items():
            merged[k] = merged.get(k, []) + [x for x in v if x not in merged.get(k, [])]
        _cache["synonyms"] = merged
    return _cache["synonyms"]  # type: ignore[return-value]


SUFFIXES = ("ational", "ations", "ation", "ments", "ment", "ings", "ing", "ities", "ity", "ness", "ical", "ally", "ies", "ied", "ers", "er", "ed", "es", "al", "ly", "s")


def stem(t: str) -> str:
    """Tiny suffix stripper so word forms match: educational/education → educ, skills → skill."""
    for suf in SUFFIXES:
        if t.endswith(suf) and len(t) - len(suf) >= 4:
            return t[: -len(suf)]
    return t


def tokenize(s: str, expand: bool = False) -> list[str]:
    toks = [t for t in re.findall(r"[a-z0-9+#]+", s.lower()) if len(t) > 1 and t not in STOP]
    if expand:
        syn = _synonyms()
        toks = toks + [x for t in toks for x in syn.get(t, [])]
    return [stem(t) for t in toks]


_cache: dict[str, object] = {}


def _load():
    if "chunks" not in _cache:
        chunks = get_store().load_chunks()
        docs = [tokenize(c.title + " " + c.text) for c in chunks]
        df: dict[str, int] = {}
        for d in docs:
            for t in set(d):
                df[t] = df.get(t, 0) + 1
        _cache.update(chunks=chunks, docs=docs, df=df, avg=(sum(map(len, docs)) / len(docs)) if docs else 1.0)
    return _cache["chunks"], _cache["docs"], _cache["df"], _cache["avg"]


def _bm25(query: list[str], docs, df, avg, k1=1.2, b=0.75) -> list[float]:
    n = len(docs)
    scores = []
    for d in docs:
        s = 0.0
        for t in set(query):
            tf = sum(1 for x in d if x == t or (len(t) > 4 and x.startswith(t)))
            if not tf:
                continue
            idf = math.log(1 + (n - df.get(t, 0) + 0.5) / (df.get(t, 0) + 0.5))
            s += idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * len(d) / avg))
        scores.append(s)
    return scores


def _vector_scores(chunks, qvec: list[float], k: int) -> dict[str, float]:
    native = get_store().vector_search(qvec, k)  # pgvector when available
    if native is not None:
        return native
    qn = math.sqrt(sum(x * x for x in qvec)) or 1.0
    out = {}
    for c in chunks:
        if not c.embedding:
            continue
        dot = sum(a * b for a, b in zip(qvec, c.embedding))
        cn = math.sqrt(sum(x * x for x in c.embedding)) or 1.0
        out[c.id] = dot / (qn * cn)
    return dict(sorted(out.items(), key=lambda kv: -kv[1])[:k])


BM25_MIN = 1.2  # below this, a lexical match is considered noise
VECTOR_MIN = 0.45  # cosine similarity floor for semantic matches


def _edit_distance(a: str, b: str) -> int:
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def is_name(word: str) -> bool:
    """Shivam's name, or a likely misspelling of it ("shovam", "shivm")."""
    for name in lexicon()["person_names"]:
        if word == name:
            return True
        if len(name) >= 5 and word[:1] == name[:1] and abs(len(word) - len(name)) <= 2 and _edit_distance(word, name) <= 2:
            return True
    return False


def fix_names(question: str) -> str:
    """Correct a misspelled name ("who is shovam" → "who is Shivam") so the model doesn't think it's someone else."""

    def fix(m: re.Match) -> str:
        w = m.group(0)
        low = w.lower()
        if low in lexicon()["person_names"] or not is_name(low):
            return w
        name = next(n for n in lexicon()["person_names"] if is_name(low) and len(n) >= 5)
        return name.capitalize()

    return re.sub(r"[A-Za-z]+", fix, question)


def is_overview(question: str) -> bool:
    """A general question about Shivam: "who is shivam", "tell me about him", "shivam kaun hai"."""
    words = re.findall(r"[a-z]+", question.lower())
    if not words:
        return False
    lex = lexicon()
    allowed, refs = set(lex["overview_words"]), set(lex["person_refs"])
    if not all(w in allowed or is_name(w) for w in words):
        return False
    return any(is_name(w) or w in refs for w in words)


OVERVIEW_TITLES = ("Profile", "About Shivam", "Career timeline")
TOPIC_BONUS = 3.0  # a chunk from a section the question is about always qualifies
TOPIC_MAX = 5  # most chunks sent to the model for a topic question (small models lose track with more)
BM25_MIN_GENERIC = 2.5  # stricter floor when the question names no topic and doesn't mention Shivam


SECTION_BY_TITLE = (
    ("Profile", "profile"),
    ("About", "about"),
    ("Experience:", "exp"),
    ("Career timeline", "exp"),
    ("Skills:", "skills"),
    ("Project", "project"),
    ("Education:", "edu"),
    ("Certifications", "certs"),
    ("Contact", "contact"),
)


def section(c: Chunk) -> str:
    """profile, about, exp, skills, project, edu, certs, contact, or other (admin knowledge notes)."""
    return next((sec for prefix, sec in SECTION_BY_TITLE if c.title.startswith(prefix)), "other")


def _named(c: Chunk) -> str:
    """The specific name in a chunk title: "Project: Talkive — AI Emotional Companion" → "talkive"."""
    if ":" not in c.title:
        return ""
    name = re.split(r"\s[—–-]\s|\s\(|,", c.title.split(":", 1)[1].strip())[0].strip().lower()
    return name if len(name) >= 4 else ""


def topics(question: str) -> set[str]:
    q = question.lower()
    return {s for t in lexicon()["topics"] if re.search(t["pattern"], q) for s in t["sections"]}


def mentions_person(question: str) -> bool:
    words = re.findall(r"[a-z]+", question.lower())
    pronouns = set(lexicon()["person_pronouns"])
    return any(is_name(w) or w in pronouns for w in words)


def retrieve(question: str, k: int = 4) -> tuple[list[Hit], str]:
    """Hits plus how they were found: overview | topic | match | person (only a general profile fallback) | none."""
    chunks, docs, df, avg = _load()
    if not chunks:
        return [], "none"
    if is_overview(question):
        picked = [c for t in OVERVIEW_TITLES for c in chunks if c.title == t]
        if picked:
            return [Hit(c.id, c.title, c.text, 1.0) for c in picked], "overview"

    wanted = topics(question)
    hits = search(question, k=k, wanted=wanted)
    if hits:
        return hits, "topic" if wanted else "match"
    if mentions_person(question):
        # About Shivam, but nothing matched (e.g. "is he married?"): let the model see his profile and say plainly what isn't known.
        picked = [c for t in OVERVIEW_TITLES for c in chunks if c.title == t]
        return [Hit(c.id, c.title, c.text, 0.0) for c in picked], "person"
    return [], "none"


def search(question: str, k: int = 4, wanted: set[str] | None = None) -> list[Hit]:
    chunks, docs, df, avg = _load()
    if not chunks:
        return []
    if wanted is None:
        if is_overview(question):
            picked = [c for t in OVERVIEW_TITLES for c in chunks if c.title == t]
            if picked:
                return [Hit(c.id, c.title, c.text, 1.0) for c in picked]
        wanted = topics(question)
    q = tokenize(question, expand=True)
    lexical = _bm25(q, docs, df, avg) if q else [0.0] * len(chunks)
    asked = question.lower()
    named = [i for i, c in enumerate(chunks) if _named(c) and _named(c) in asked]  # "Tell me about Company DBA AI"
    for i in named:
        lexical[i] += 10.0
    floor = BM25_MIN if (wanted or mentions_person(question)) else BM25_MIN_GENERIC
    lex_rank = [i for i in sorted(range(len(chunks)), key=lambda i: -lexical[i]) if lexical[i] >= floor]
    if wanted:
        # Topic question: every chunk of the asked-about sections, best lexical match first, then any strong other match.
        # Near-equal scores keep the content order (newest role / degree first).
        in_topic = sorted((i for i, c in enumerate(chunks) if section(c) in wanted), key=lambda i: (-round(lexical[i] * 2) / 2, i))
        # Also any chunk outside the topic that holds a question word the topic chunks don't have at all
        # ("does he have cloud experience?" → "cloud" only appears in his certifications).
        has = lambda d, t: any(x == t or (len(t) > 4 and x.startswith(t)) for x in d)  # noqa: E731
        # Words that only named the topic ("tech stack", "experience") don't count.
        patterns = [t["pattern"] for t in lexicon()["topics"] if set(t["sections"]) & wanted]
        is_topic_word = lambda w: any(re.search(p, w) for p in patterns)  # noqa: E731
        novel = {t for t in q if not any(has(docs[i], t) for i in in_topic) and not is_topic_word(t)}
        # Two-word phrases from the question found verbatim elsewhere ("project management" → a certification).
        words = [w for w in re.findall(r"[a-z0-9+#]+", asked) if w not in STOP and len(w) > 1]
        phrases = [f"{a} {b}" for a, b in zip(words, words[1:]) if not (is_topic_word(a) and is_topic_word(b))]
        extra = [
            i
            for i in sorted(range(len(chunks)), key=lambda i: -lexical[i])
            if i not in in_topic and lexical[i] > 0 and (any(has(docs[i], t) for t in novel) or any(p in chunks[i].text.lower() for p in phrases))
        ][:2]
        if named:  # a specific project/role/degree was asked about: that, plus a little surrounding context
            best = list(dict.fromkeys(named + in_topic[:2]))[:3]
        else:
            # Strong matches outside the topic come right after the best topic chunk ("cloud experience" → the
            # Cloud Computing certification), and general questions read best with the section's summary first.
            summary = [i for i in in_topic if chunks[i].title in ("Projects overview", "Career timeline")]
            best = list(dict.fromkeys(summary + in_topic[:1] + extra + in_topic))[:TOPIC_MAX]
        return [Hit(chunks[i].id, chunks[i].title, chunks[i].text, round(lexical[i] + TOPIC_BONUS, 5)) for i in best]

    vec_rank: list[int] = []
    vec_sims: dict[int, float] = {}
    qvec = get_embedder().embed([question])
    if qvec:
        id_to_idx = {c.id: i for i, c in enumerate(chunks)}
        vec_sims = {id_to_idx[cid]: sim for cid, sim in _vector_scores(chunks, qvec[0], 12).items() if cid in id_to_idx}
        vec_rank = [i for i, sim in sorted(vec_sims.items(), key=lambda kv: -kv[1]) if sim >= VECTOR_MIN]

    fused: dict[int, float] = {}
    for rank_list in (lex_rank, vec_rank):
        for r, i in enumerate(rank_list):
            fused[i] = fused.get(i, 0.0) + 1.0 / (60 + r)
    best = sorted(fused, key=lambda i: -fused[i])[:k]
    return [Hit(chunks[i].id, chunks[i].title, chunks[i].text, round(fused[i], 5)) for i in best]
