"""Prepare the database: seed content, build SHIRA's index, and optionally store a resume PDF.

The API does the first two automatically on startup; this script is for doing it ahead of time
or for resetting content. Uses MONGODB_URI if set, otherwise DATABASE_URL / local SQLite.

Usage (from the backend folder):
    python scripts/init_db.py                       # seed (only if empty) + index
    python scripts/init_db.py --resume path/to.pdf  # also store the resume in the database
    python scripts/init_db.py --reseed              # overwrite content with shared/content.seed.json
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.ai.retrieval import rebuild_index  # noqa: E402
from app.content import load_seed, save_section, seed_if_empty  # noqa: E402
from app.schemas import SECTION_KEYS  # noqa: E402
from app.store import get_store  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--resume", type=Path, help="PDF to store as the downloadable resume")
    ap.add_argument("--reseed", action="store_true", help="overwrite all content with the seed file")
    args = ap.parse_args()

    store = get_store()
    store.init()
    print(f"Storage: {store.kind}")
    if args.reseed:
        seed = load_seed()
        for k in SECTION_KEYS:
            save_section(k, seed[k])
        print("Content overwritten from seed.")
    elif seed_if_empty():
        print("Content seeded.")
    else:
        print("Content already present — left unchanged.")

    if args.resume:
        data = args.resume.read_bytes()
        if not data.startswith(b"%PDF-"):
            sys.exit("Resume must be a PDF.")
        store.put_resume(args.resume.name, data)
        print(f"Resume stored ({len(data) // 1024} KB).")

    print(f"SHIRA knowledge index: {rebuild_index()} chunks.")


if __name__ == "__main__":
    main()
