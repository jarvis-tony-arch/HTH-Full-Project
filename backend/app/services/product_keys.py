"""One stable key per product listing, e.g. "amazon:B09N3ZNHTY".

Mirrors `identify()` in mobile/lib/features/reviews/link_parser.dart, so the
same listing gets the same key whether the phone or the server reads it.
"""
from __future__ import annotations

import re
from urllib.parse import parse_qs, urlparse

_AMAZON = re.compile(r"/(?:dp|gp/product|gp/aw/d|product-reviews|gp/offer-listing)/([A-Z0-9]{10})(?:[/?]|$)", re.I)
_FK_PID = re.compile(r"^[A-Z0-9]{16}$", re.I)
_FK_ITM = re.compile(r"/(?:p|product-reviews)/(itm[a-z0-9]+)", re.I)
_MYNTRA = re.compile(r"/(\d{6,10})(?:/buy)?/?$")
_MYNTRA_REV = re.compile(r"/reviews/(\d{6,10})")
_AJIO = re.compile(r"/p/([a-z0-9_-]+)", re.I)
_DIGITS_P = re.compile(r"/p/(\d+)")


def _host(netloc: str) -> str:
    return re.sub(r"^(www|m)\.", "", (netloc or "").lower().split(":")[0])


def product_key(url: str | None) -> str | None:
    """"platform:id" for a product URL on a shop HTH knows, else None."""
    if not url:
        return None
    try:
        u = urlparse(url.strip())
    except ValueError:
        return None
    host, path = _host(u.netloc), u.path or ""
    q = {k: v[0] for k, v in parse_qs(u.query).items() if v}

    if host in ("amazon.in", "amazon.com") or host.endswith(".amazon.in"):
        m = _AMAZON.search(path)
        asin = m.group(1) if m else q.get("asin")
        return f"amazon:{asin.upper()}" if asin and re.fullmatch(r"[A-Z0-9]{10}", asin, re.I) else None
    if host == "flipkart.com" or host.endswith(".flipkart.com"):
        pid = q.get("pid")
        if pid and _FK_PID.match(pid):
            return f"flipkart:{pid.upper()}"
        m = _FK_ITM.search(path)
        return f"flipkart:{m.group(1)}" if m else None
    if host == "myntra.com":
        m = _MYNTRA.search(path) or _MYNTRA_REV.search(path)
        return f"myntra:{m.group(1)}" if m else None
    if host == "ajio.com" or host.endswith(".ajio.com"):
        m = _AJIO.search(path)
        return f"ajio:{m.group(1)}" if m else None
    for shop, hosts in (("nykaa", ("nykaa.com", "nykaafashion.com")), ("croma", ("croma.com",)),
                        ("reliance", ("reliancedigital.in",))):
        if host in hosts:
            m = _DIGITS_P.search(path)
            return f"{shop}:{m.group(1)}" if m else None
    return None
