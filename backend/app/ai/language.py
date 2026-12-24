"""Reply language for SHIRA: English, or Hinglish (Hindi written in Roman letters).

The word lists live in shared/hinglish.json so the website's offline mode detects Hinglish the same way.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

from ..config import get_settings

DEVANAGARI = re.compile(r"[\u0900-\u097F]")
WORD = re.compile(r"[a-z]+")


@lru_cache
def lexicon() -> dict:
    path = Path(get_settings().seed_path).parent / "hinglish.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    data["marker_set"] = set(data["markers"]) - set(data["ambiguous"])
    return data


def is_hinglish(text: str) -> bool:
    if DEVANAGARI.search(text):
        return True
    words = WORD.findall(text.lower())
    hits = {w for w in words if w in lexicon()["marker_set"]}
    # Two Hindi function words, or one in a very short question ("uski cgpa?"), is a reliable signal.
    return len(hits) >= 2 or (len(hits) == 1 and len(words) <= 4)


def resolve(requested: str, question: str) -> str:
    """'en' or 'hinglish'. 'auto' follows the language the visitor wrote in."""
    if requested in ("en", "hinglish"):
        return requested
    return "hinglish" if is_hinglish(question) else "en"


def reply(key: str) -> str:
    return lexicon()["replies"][key]


HINGLISH_INSTRUCTION = """

Language: reply in natural Hinglish, which is Hindi written ONLY in Roman (English) letters, the way people type in chat.
Keep technical terms, job titles, company names, project names and certification names in English.
Use respectful forms for Shivam ("Shivam ... karte hain"). You are female ("main ... karti hoon").
Example style: "Shivam abhi Innthink Technology me Associate Database Administrator hain aur production SQL Server environments monitor karte hain."
If <context> does not answer the question, reply exactly: "Iske baare me mere paas verified jaankari nahi hai. Aap Shivam se directly contact kar sakte hain." Do not mention unrelated projects or facts.
Never use Devanagari script. Every rule above still applies."""

ENGLISH_INSTRUCTION = "\n\nLanguage: reply in English."
