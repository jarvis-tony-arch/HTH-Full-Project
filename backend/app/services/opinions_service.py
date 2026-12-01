"""Independent opinions: YouTube, through its official API only.

The key lives in a backend environment variable (never in the app):
  YOUTUBE_API_KEY   YouTube Data API v3 (free quota)
If the key is missing, the source reports configured=False and returns
nothing. Nothing is ever made up.
"""
from __future__ import annotations

import html
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

_UA = "HTH-review-analyser/1.0 (academic project)"
_TIMEOUT = 8
_cache: dict[str, tuple[float, dict]] = {}
_CACHE_SECONDS = 6 * 3600


def _get(url: str, headers: dict | None = None, data: bytes | None = None) -> dict:
    req = urllib.request.Request(url, data=data, headers={"User-Agent": _UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=_TIMEOUT) as r:  # noqa: S310 (fixed https hosts)
        return json.loads(r.read().decode("utf-8"))


def _short(text: str, n: int = 400) -> str:
    text = " ".join((text or "").split())
    return text if len(text) <= n else text[: n - 1].rsplit(" ", 1)[0] + "…"


# ─── YouTube ──────────────────────────────────────────────────────────
def youtube(query: str, max_videos: int = 4, comments_per_video: int = 15) -> dict:
    key = os.getenv("YOUTUBE_API_KEY")
    if not key:
        return {"configured": False, "items": []}
    base = "https://www.googleapis.com/youtube/v3"
    try:
        s = _get(f"{base}/search?" + urllib.parse.urlencode({
            "part": "snippet", "q": f"{query} review", "type": "video", "maxResults": max_videos,
            "regionCode": "IN", "relevanceLanguage": "en", "safeSearch": "moderate", "key": key,
        }))
    except (urllib.error.URLError, TimeoutError, ValueError) as e:
        return {"configured": True, "items": [], "error": f"YouTube search failed: {type(e).__name__}"}
    items = []
    for v in s.get("items", []):
        vid = (v.get("id") or {}).get("videoId")
        sn = v.get("snippet") or {}
        if not vid:
            continue
        comments: list[str] = []
        try:
            c = _get(f"{base}/commentThreads?" + urllib.parse.urlencode({
                "part": "snippet", "videoId": vid, "maxResults": comments_per_video,
                "order": "relevance", "textFormat": "plainText", "key": key,
            }))
            for t in c.get("items", []):
                top = ((t.get("snippet") or {}).get("topLevelComment") or {}).get("snippet") or {}
                if top.get("textDisplay"):
                    comments.append(_short(top["textDisplay"], 300))
        except (urllib.error.URLError, TimeoutError, ValueError):
            pass  # comments disabled on many videos
        items.append({
            "source": "youtube",
            "title": html.unescape(sn.get("title", "")),
            "text": _short(html.unescape(sn.get("description", ""))),
            "channel": html.unescape(sn.get("channelTitle", "")),
            "published": (sn.get("publishedAt") or "")[:10],
            "url": f"https://www.youtube.com/watch?v={vid}",
            "comments": comments,
        })
    return {"configured": True, "items": items}


def independent_opinions(query: str) -> dict:
    query = " ".join((query or "").split())[:120]
    if not query:
        return {"query": "", "youtube": {"configured": False, "items": []}}
    hit = _cache.get(query.lower())
    if hit and hit[0] > time.time():
        return hit[1]
    out = {"query": query, "youtube": youtube(query)}
    if not out["youtube"].get("error"):
        _cache[query.lower()] = (time.time() + _CACHE_SECONDS, out)
    return out
