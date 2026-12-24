"""Reading, writing and seeding portfolio content."""

from __future__ import annotations

import json
import logging
from pathlib import Path

from .config import get_settings
from .schemas import SECTION_KEYS, SECTION_MODELS, PortfolioContent
from .store import get_store

log = logging.getLogger("portfolio.content")


def load_seed() -> dict:
    path = Path(get_settings().seed_path)
    data = json.loads(path.read_text(encoding="utf-8"))
    PortfolioContent.model_validate(data)  # the seed must always be valid
    return data


def get_content() -> dict:
    rows = get_store().content_rows()
    missing = [k for k in SECTION_KEYS if k not in rows]
    if missing:
        seed = load_seed()
        for k in missing:
            rows[k] = seed[k]
    return {k: rows[k] for k in SECTION_KEYS}


def save_section(key: str, payload) -> dict | list:
    adapter = SECTION_MODELS[key]
    value = adapter.validate_python(payload)
    data = adapter.dump_python(value, mode="json")
    get_store().put_section(key, data)
    return data


def seed_if_empty() -> bool:
    store = get_store()
    if store.has_content():
        return False
    seed = load_seed()
    for key in SECTION_KEYS:
        store.put_section(key, seed[key])
    log.info("Seeded portfolio content from %s", get_settings().seed_path)
    return True
