"""Watched products: is there something worth a notification?

The phone re-reads a watched product's page about once a day (price and the
newest reviews it hasn't seen before) and asks here. Two alerts, both plain
rules (see tests/test_watch.py):

  price_drop    the price is at least DROP_SHARE below the price the user
                was last told about (or the price when they started watching)
  new_problems  among the new reviews, a serious fault ("stopped working",
                "arrived damaged"...) is reported by at least MIN_NEW_REPORTS
                buyers AND by a clearly larger share than before (at least
                twice the share in the original check, and at least 10%), so
                a product with a steady 1% fault rate doesn't ping every day.
"""
from __future__ import annotations

from datetime import datetime

from app.services import price_service as ps
from app.services.product_keys import product_key

DROP_SHARE = 0.05
MIN_NEW_REPORTS = 2
MIN_NEW_SHARE = 0.10


def price_drop(alert_price, price) -> dict | None:
    old, new = ps.valid_price(alert_price), ps.valid_price(price)
    if old is None or new is None or new > old * (1 - DROP_SHARE):
        return None
    pct = round((1 - new / old) * 100)
    return {"from": old, "to": new, "saving": round(old - new), "percent": pct,
            "text": f"Now {ps.rupees(new)} (was {ps.rupees(old)}, {pct}% less)"}


def new_problems(reviews: list[dict], platform: str, category: str, baseline: dict | None) -> list[dict]:
    from app.services import review_insights as ins
    from app.services.review_analyzer import clean_reviews
    if not reviews:
        return []
    cleaned, _ = clean_reviews([{"platform": platform, "reviews": reviews}])
    baseline = baseline or {}
    out = []
    for p in ins.problems(cleaned, category):
        before = float(baseline.get(p["key"]) or 0)
        if p["severity"] == "high" and p["count"] >= MIN_NEW_REPORTS and p["share"] >= max(MIN_NEW_SHARE, 2 * before):
            out.append({**p, "before": before,
                        "text": f"{p['count']} of {len(cleaned)} new reviews say: {p['label'].lower()}"})
    return out


def check(db, payload: dict, now: datetime | None = None) -> dict:
    now = now or datetime.utcnow()
    product = payload.get("product") or {}
    platform = product.get("platform") or ""
    key = product_key(product.get("url"))
    price = ps.valid_price(product.get("price"))
    status = {}
    if db is not None and key and price is not None:
        status = ps.record(db, [{"key": key, "platform": platform, "price": price, "source": "watch"}], now)
    hist = ps.history(db, key, now) if db is not None and key else []
    outlier = status.get(key) == "outlier"
    return {
        "key": key,
        "price": ps.insight(price, hist, now, platform, outlier=outlier),
        # A price that looks like a misread never triggers a "price drop".
        "price_drop": None if outlier else price_drop(payload.get("alert_price"), price),
        "new_problems": new_problems(payload.get("reviews") or [], platform, payload.get("category") or "general",
                                     payload.get("baseline")),
        "new_reviews": len(payload.get("reviews") or []),
    }
