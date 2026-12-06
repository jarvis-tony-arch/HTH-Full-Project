"""Free checks before sign-in.

Someone who hasn't signed in can check FREE_CHECKS different products; after
that /analyze-reviews asks them to sign in (free). They are told apart by a
random install id the app or browser makes ("X-HTH-Guest"), never by personal
data. Checking the same product again, a check that fails, and a "Not enough
reviews" answer don't use up a free check.

If the database can't be reached the check is allowed: a shopper is never
blocked because Neon is asleep.
"""
from __future__ import annotations

import logging
import re

from sqlalchemy.orm import Session

from app.models import GuestCheckDB
from app.services.product_keys import product_key

log = logging.getLogger(__name__)

FREE_CHECKS = 3
_GUEST = re.compile(r"^[A-Za-z0-9_-]{16,64}$")
_NO_VERDICT = "Not enough reviews"


def guest_id(raw: str | None) -> str | None:
    """The install id from the header, if it looks like one we made."""
    raw = (raw or "").strip()
    return raw if _GUEST.fullmatch(raw) else None


def check_key(payload: dict) -> str:
    """Same product, same key: the shop's product id, else the title."""
    product = payload.get("product") or {}
    key = product_key(product.get("url"))
    if key:
        return key
    title = re.sub(r"\s+", " ", (product.get("title") or "").lower()).strip()
    return f"title:{title[:110]}"


def counts(result: dict) -> bool:
    """Only a real answer uses up a free check."""
    return (result.get("verdict") or {}).get("label") != _NO_VERDICT


def _used(db: Session, guest: str) -> set[str]:
    return {k for (k,) in db.query(GuestCheckDB.key).filter(GuestCheckDB.guest_id == guest).all()}


def allowed(db: Session, guest: str, key: str) -> bool:
    try:
        used = _used(db, guest)
    except Exception:  # noqa: BLE001
        log.exception("free checks: couldn't read guest checks")
        db.rollback()
        return True
    return key in used or len(used) < FREE_CHECKS


def record(db: Session, guest: str, key: str, used_up: bool) -> int | None:
    """Saves the check when it counts; returns how many free checks are left
    (None if the database couldn't say)."""
    try:
        used = _used(db, guest)
        if used_up and key not in used:
            db.add(GuestCheckDB(guest_id=guest, key=key))
            db.commit()
            used.add(key)
        return max(0, FREE_CHECKS - len(used))
    except Exception:  # noqa: BLE001
        log.exception("free checks: couldn't save guest check")
        db.rollback()
        return None
