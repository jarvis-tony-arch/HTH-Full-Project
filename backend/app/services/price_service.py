"""Price check: "Should I buy now?" from HTH's own price history.

Every time a product page is read (a check, or a watched product being
re-checked), the price shown on that page is stored. Nothing is scraped from
price-tracker sites and nothing is guessed: until HTH has seen a product's
price on enough different days, it says so instead of judging.

Rules (all plain arithmetic, see tests/test_price_service.py):
  * One point per day per product (the lowest price seen that day, in IST),
    so many checks on one day don't outweigh a quiet week.
  * A judgement needs prices from at least MIN_DAYS different days spread
    over at least MIN_SPAN_DAYS, within the last WINDOW_DAYS.
  * lowest: within 1% of the lowest price seen
    below_usual: at least 5% under the usual (median) price
    above_usual: at least 8% over the usual price
    stable: highest and lowest are within 2% of each other
"""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta
from statistics import median

from app.services.product_keys import product_key

PRICE_MIN, PRICE_MAX = 1.0, 5_000_000.0
DEDUP_HOURS = 6          # same price again within this time isn't a new point
WINDOW_DAYS = 90
MIN_DAYS = 3
MIN_SPAN_DAYS = 7
OUTLIER_FACTOR = 4.0     # 4x off the recent usual price = almost surely a misread
IST = timedelta(hours=5, minutes=30)

LABELS = {"amazon": "Amazon", "flipkart": "Flipkart", "myntra": "Myntra", "ajio": "AJIO", "nykaa": "Nykaa",
          "croma": "Croma", "reliance": "Reliance Digital"}
_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
NOTE = ("Prices are the ones shown on the shop page when the product was checked with HTH. "
        "Bank, card and coupon offers aren't included.")


def valid_price(x) -> float | None:
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return v if PRICE_MIN <= v <= PRICE_MAX else None


def rupees(x: float) -> str:
    """₹1,29,999 (Indian digit grouping)."""
    n = int(round(x))
    s = str(abs(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        s = ",".join(groups) + "," + tail
    return ("-" if n < 0 else "") + "₹" + s


def day_label(d: date) -> str:
    return f"{d.day} {_MONTHS[d.month - 1]}"


def ist_day(t: datetime) -> date:
    return (t + IST).date()


# ─── what to record ──────────────────────────────────────────────────
def observations(payload: dict) -> list[dict]:
    """Prices shown on pages the phone read: the shared product, the other
    shops whose product pages were read, and confirmed matches' listings."""
    out: dict[str, dict] = {}

    def add(platform, url, price, source):
        key, p = product_key(url), valid_price(price)
        if key and p is not None and key not in out:
            out[key] = {"key": key, "platform": platform or key.split(":")[0], "price": p, "source": source}

    product = payload.get("product") or {}
    add(product.get("platform"), product.get("url"), product.get("price"), "check")
    for s in payload.get("sources") or []:
        meta = s.get("meta") or {}
        add(s.get("platform"), s.get("url") or meta.get("url"), meta.get("price"), "check")
    for l in payload.get("listings") or []:
        add(l.get("platform"), l.get("url"), l.get("price"), "listing")
    return list(out.values())


def is_outlier(price: float, recent: list[float]) -> bool:
    if len(recent) < 3:
        return False
    usual = median(recent)
    return price > usual * OUTLIER_FACTOR or price < usual / OUTLIER_FACTOR


# ─── database side ───────────────────────────────────────────────────
def history(db, key: str, now: datetime) -> list[tuple[datetime, float]]:
    from app.models import PriceObservationDB as P
    rows = (db.query(P.observed_at, P.price).filter(P.product_key == key, P.observed_at >= now - timedelta(days=WINDOW_DAYS))
            .order_by(P.observed_at).all())
    return [(r[0], float(r[1])) for r in rows]


def record(db, obs: list[dict], now: datetime) -> dict[str, str]:
    """Store new prices. Returns key -> "added" | "repeat" | "outlier"."""
    from app.models import PriceObservationDB as P
    status: dict[str, str] = {}
    for o in obs:
        h = history(db, o["key"], now)
        if h and now - h[-1][0] < timedelta(hours=DEDUP_HOURS) and abs(h[-1][1] - o["price"]) < 0.5:
            status[o["key"]] = "repeat"
            continue
        if is_outlier(o["price"], [p for t, p in h if t >= now - timedelta(days=30)]):
            status[o["key"]] = "outlier"
            continue
        db.add(P(product_key=o["key"], platform=o["platform"][:30], price=o["price"], source=o["source"], observed_at=now))
        status[o["key"]] = "added"
    db.commit()
    return status


# ─── the judgement ───────────────────────────────────────────────────
def daily_lows(hist: list[tuple[datetime, float]]) -> list[tuple[date, float]]:
    lows: dict[date, float] = {}
    for t, p in hist:
        d = ist_day(t)
        lows[d] = min(p, lows.get(d, p))
    return sorted(lows.items())


def _elsewhere(current: float, platform: str, shops: list[dict]) -> dict | None:
    """A confirmed same product that is clearly cheaper on another shop."""
    best = None
    for s in shops or []:
        p = valid_price(s.get("price"))
        if p is None or s.get("platform") == platform:
            continue
        saving = current - p
        if saving >= max(10.0, current * 0.01) and (best is None or p < best["price"]):
            best = {"platform": s.get("platform"), "label": s.get("label") or LABELS.get(s.get("platform"), ""),
                    "price": p, "saving": round(saving), "url": s.get("url") or ""}
    return best


def insight(current, hist: list[tuple[datetime, float]], now: datetime, platform: str = "",
            shops: list[dict] | None = None, outlier: bool = False, seen_now: bool = True) -> dict:
    """seen_now=False when `current` is already the latest point in `hist`
    (the read-only history endpoint), so it isn't counted again as today."""
    cur = valid_price(current)
    base = {"current": cur, "platform": platform, "status": "unknown", "advice": None, "headline": "", "detail": "",
            "lowest": None, "typical": None, "highest": None, "days_seen": 0, "since": None, "history": [],
            "elsewhere": None, "note": NOTE}
    if cur is None:
        return {**base, "headline": "No price found on the shop page"}
    base["elsewhere"] = _elsewhere(cur, platform, shops or [])

    # The price on the page right now counts as seen today (unless it looks
    # like a misread), even if the database couldn't be reached.
    days = daily_lows(hist if (outlier or not seen_now) else [*hist, (now, cur)])
    base["history"] = [{"date": d.isoformat(), "price": round(p, 2)} for d, p in days]
    base["days_seen"] = len(days)
    if days:
        lo_day, lo = min(days, key=lambda x: (x[1], -x[0].toordinal()))  # latest day at the lowest price
        base.update(lowest={"price": lo, "date": lo_day.isoformat()}, highest=max(p for _, p in days),
                    since=days[0][0].isoformat())
    today = ist_day(now)

    if outlier:
        usual = median(p for _, p in days) if days else None
        return {**base, "status": "unsure", "advice": None, "typical": usual,
                "headline": "This price looks unusual",
                "detail": (f"HTH usually sees about {rupees(usual)} for this product. " if usual else "")
                + "Please check the price on the shop page before buying."}

    span = (days[-1][0] - days[0][0]).days if days else 0
    if len(days) < MIN_DAYS or span < MIN_SPAN_DAYS:
        n = len(days)
        detail = (f"HTH has prices from {n} day{'s' if n != 1 else ''} so far. Once it has prices from "
                  f"{MIN_DAYS} different days over at least a week, it will tell you whether now is a good time to buy.")
        earlier = [(d, p) for d, p in days if d < today and p < cur - 0.5]
        if earlier:
            d, p = min(earlier, key=lambda x: x[1])
            detail = f"It was {rupees(p)} on {day_label(d)}. " + detail
        return {**base, "status": "collecting", "advice": None,
                "headline": "Price tracking has started" if n <= 1 else "Still learning this product's usual price",
                "detail": detail}

    prices = [p for _, p in days]
    usual, lo, hi = median(prices), min(prices), max(prices)
    base["typical"] = usual
    lo_txt = f"lowest {rupees(lo)} on {day_label(date.fromisoformat(base['lowest']['date']))}"
    seen = f"Based on prices from {len(days)} days since {day_label(days[0][0])}."
    if hi <= lo * 1.02 and abs(cur - usual) <= usual * 0.02:
        return {**base, "status": "stable", "advice": "fair", "headline": "Price has been steady",
                "detail": f"It has stayed at about {rupees(usual)}. {seen}"}
    if cur <= lo * 1.01:
        more = f" (usually {rupees(usual)})" if usual >= cur * 1.03 else ""
        return {**base, "status": "lowest", "advice": "good_time", "headline": "Lowest price HTH has seen",
                "detail": f"{rupees(cur)} is the lowest price seen{more}. {seen}"}
    if cur <= usual * 0.95:
        return {**base, "status": "below_usual", "advice": "good_time", "headline": "Below its usual price",
                "detail": f"Usually {rupees(usual)}; {lo_txt}. {seen}"}
    if cur >= usual * 1.08:
        return {**base, "status": "above_usual", "advice": "wait", "headline": "Higher than usual, consider waiting",
                "detail": f"Usually {rupees(usual)}; {lo_txt}. {seen}"}
    return {**base, "status": "usual", "advice": "fair", "headline": "Around its usual price",
            "detail": f"Usually {rupees(usual)}; {lo_txt}. {seen}"}


def price_check(db, payload: dict, result: dict, now: datetime | None = None) -> dict:
    """Record the prices in this check and judge the shared product's price."""
    now = now or datetime.utcnow()
    product = payload.get("product") or {}
    platform = product.get("platform") or ""
    shops = (result.get("cross_platform") or {}).get("shops") or []
    key = product_key(product.get("url"))
    obs = observations(payload)
    status = record(db, obs, now) if db is not None else {}
    hist = history(db, key, now) if (db is not None and key) else []
    return insight(product.get("price"), hist, now, platform, shops, outlier=status.get(key) == "outlier")


# ─── read-only history (GET /products/.../price-history) ─────────────
HISTORY_LIMIT = 500      # newest observations returned; daily lows cover the whole window
_KEY_RE = re.compile(r"(amazon|flipkart|myntra|ajio|nykaa|croma|reliance):[A-Za-z0-9_-]{1,80}")


def valid_key(key: str | None) -> str | None:
    """A "platform:id" key in the shape product_key() makes, else None."""
    key = (key or "").strip()
    return key if _KEY_RE.fullmatch(key) else None


def price_history(db, key: str, now: datetime | None = None) -> dict:
    """What HTH has seen for one product over the last WINDOW_DAYS, judged
    with the same rules as a check, against the latest price seen. Reads only."""
    from app.models import PriceObservationDB as P
    now = now or datetime.utcnow()
    rows = (db.query(P.observed_at, P.price, P.source)
            .filter(P.product_key == key, P.observed_at >= now - timedelta(days=WINDOW_DAYS))
            .order_by(P.observed_at).all())
    hist = [(r[0], float(r[1])) for r in rows]
    platform = key.split(":", 1)[0]
    extra = {"key": key, "window_days": WINDOW_DAYS,
             "observations": [{"observed_at": t, "price": round(float(p), 2), "source": src or "check"}
                              for t, p, src in rows[-HISTORY_LIMIT:]]}
    if not hist:
        base = insight(None, [], now, platform)
        return {**base, **extra, "latest": None, "status": "unknown",
                "headline": "HTH hasn't seen a price for this product yet",
                "detail": "A price is recorded each time someone checks this product with HTH."}
    latest_at, latest = hist[-1]
    result = insight(latest, hist, now, platform, seen_now=False)
    result.pop("elsewhere", None)
    return {**result, **extra, "latest": {"price": round(latest, 2), "observed_at": latest_at}}
