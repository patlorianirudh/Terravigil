"""Synchronize one immutable teaching survey in its own Firebase branch."""
import json
from pathlib import Path


def sync_snapshot(reference):
    expected = json.loads((Path(__file__).resolve().parents[1] / 'backend/court-survey.json').read_bytes())
    saved, etag = reference.get(etag=True)
    if saved is None:
        reference.set_if_unchanged(etag, expected)
        saved = reference.get()
    return 'verified' if saved == expected else 'conflict'
