"""Ask about the product: answers counted from the reviews, never invented.

How a question is answered:
  1. Find what it is about. Known topics (the product type's details such as
     "bass" or "heating", HTH's broad aspects, and how people use it such as
     "gym" or "office calls") bring their synonyms; any other word is
     searched as written ("waterproof" also finds "waterproofing").
  2. Find the reviews whose sentences mention it. When a question names two
     things ("bass at the gym"), a review must mention both.
  3. Count how buyers feel about it, sentence by sentence ("no heating" is
     praise, "heats up" is a complaint), balanced to the shop's real star
     split like every other share in HTH.
  4. Fewer than MIN_OPINIONS reviews with an opinion: say so and show the
     ones there are, with no "mostly yes/no". Nothing found: say buyers don't
     talk about it.

There is no text generation: every sentence shown is either a count or a
buyer's own words.
"""
from __future__ import annotations

import re
from statistics import median, quantiles

from app.services.nlp_service import is_hinglish, normalize_hinglish
from app.services.review_analyzer import (_COMPLAINT, _LARGE, _SMALL, _TRUE, ASPECTS, _quote, about, opinion_polarity as qa_polarity, topic_polarity,
                                         sentences)
from app.services.review_insights import CATEGORY_LABELS, FINE

MIN_REVIEWS = 3   # reviews that mention it, to search for a narrower question
MIN_OPINIONS = 5  # reviews with a clear opinion, to say "mostly positive/negative"
MAX_CONCEPTS = 3

# How people use things. Context for a question, never the subject on its own
# unless it is the only thing asked about.
USAGE: list[tuple[str, str, list[str]]] = [
    ("gym", "workouts", [r"gym", r"work ?outs?", r"exercis\w*", r"running", r"jogging", r"sweat\w*", r"sports?", r"cycling", r"yoga"]),
    ("office", "office & work calls", [r"office", r"meetings?", r"zoom", r"teams", r"work from home", r"wfh", r"online class\w*"]),
    ("gaming", "gaming", [r"gaming", r"games?", r"pubg", r"bgmi", r"free ?fire", r"\bcod\b"]),
    ("travel", "travel", [r"travel\w*", r"flights?", r"train", r"commut\w*", r"\bbus\b", r"trips?"]),
    ("kids", "children", [r"kids?", r"child(ren)?", r"\bsons?\b", r"daughters?", r"baby", r"babies"]),
    ("daily", "daily use", [r"daily (use|usage|wear)", r"everyday", r"every day", r"regular use"]),
    ("summer", "hot weather", [r"summer", r"hot weather", r"humid\w*"]),
    ("winter", "cold weather", [r"winter", r"cold weather", r"warm(th)?\b"]),
    ("oily", "oily skin", [r"oily skin"]),
    ("dry", "dry skin", [r"dry skin"]),
    ("sensitive", "sensitive skin", [r"sensitive skin"]),
    ("sleep", "sleeping", [r"sleep\w*", r"night"]),
]

# Topics whose words only qualify another one: in "easy to clean" the
# question is about cleaning, in "good quality fabric" about the fabric.
WEAK_TOPICS = {"fine:ease", "aspect:quality", "fine:quality", "fine:performance:general"}

# Faults people ask about directly ("Does it stop working?").
FAULTS: list[tuple[str, str, list[str]]] = [
    ("stopped", "stopping working", [r"stop(s|ped|ping)? working", r"not working", r"(doesn'?t|does not|didn'?t|did not|won'?t) work",
                                     r"stopped", r"dead", r"died", r"stop(s|ped)? (charging|turning on)"]),
]

STOP = set("""
a an the is are was were be been being it its it's this that these those i me my we our you your he she they them
does do did doing done how what which why when where who whom will would can could should shall may might must
for of to in on at by with about from into over under as and or but if so than then too very really much many
any some all good bad nice ok okay fine great best worse better product item thing one buy buying bought get
people buyers buyer customers say says said tell know think there here use using used have has had not no yes
also just only even still like as well kind type please want need sir mam maam hai kya
long last lasts lasting often enough properly overall while during after before since
being getting gets got use usage issue issues problem problems run runs
hain ka ki ke ko mein me bhi toh aur ye yeh wo woh kaisa kaisi kaise kitna kitni kitne acha accha achha theek thik
""".split())
# "sound quality", "battery life", "heating issue": the second word only
# qualifies the first, so it isn't a separate thing to look for.
QUALIFIERS = {"quality", "life", "level", "levels", "issue", "issues", "problem", "problems", "performance", "backup"}

_FIGURE = re.compile(
    r"(\d+(?:\.\d+)?)\s*(?:(?:-|to|or)\s*(\d+(?:\.\d+)?)\s*)?\+?\s*(hours?|hrs?|hr|days?|weeks?|months?|minutes?|mins?)\b", re.I)
_UNITS = {"hour": "hours", "hr": "hours", "hrs": "hours", "day": "days", "week": "weeks", "month": "months",
          "minute": "minutes", "min": "minutes", "mins": "minutes"}
_HOW_MUCH = re.compile(r"\bhow (long|many|much)\b|\b(last|lasts|backup|battery life)\b", re.I)


def _rx(words: list[str]) -> re.Pattern:
    return re.compile(r"\b(" + "|".join(words) + r")\b", re.I)


def _topics(category: str) -> list[dict]:
    """All topics in matching order: how it's used ("gaming", "gym") first,
    so "heats up while gaming" is about heating *during* gaming; then this
    product type's details, HTH's broad aspects, other product types' details."""
    out = [{"key": f"fault:{key}", "label": label, "rx": _rx(words), "kind": "aspect"} for key, label, words in FAULTS]
    for key, label, words in USAGE:
        out.append({"key": f"use:{key}", "label": label, "rx": _rx(words), "kind": "context"})
    seen = set()
    for key, label, words in FINE.get(category, FINE["general"]):
        out.append({"key": f"fine:{key}", "label": label, "rx": _rx(words), "kind": "aspect"})
        seen.add(key)
    for key, spec in ASPECTS.items():
        out.append({"key": f"aspect:{key}", "label": spec["label"], "rx": _rx(spec["words"]), "kind": "aspect"})
    for cat, items in FINE.items():
        for key, label, words in items:
            if cat != category and key not in seen:
                seen.add(key)
                out.append({"key": f"fine:{key}", "label": label, "rx": _rx(words), "kind": "aspect"})
    return out


def _stem(w: str) -> str:
    for suf in ("ing", "es", "ed", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 4:
            return w[: -len(suf)]
    return w


def concepts(question: str, category: str) -> list[dict]:
    """What the question is about, in the order asked (max MAX_CONCEPTS)."""
    q = question.strip().lower()
    if is_hinglish(q):
        q = normalize_hinglish(q)
    taken: list[tuple[int, int]] = []
    found: list[tuple[int, dict]] = []
    for t in _topics(category):
        for m in t["rx"].finditer(q):
            if m.group(0).lower() in STOP or any(m.start() < e and s < m.end() for s, e in taken):
                continue  # a filler word, or an earlier topic already covers these words
            taken.append((m.start(), m.end()))  # a topic's other words are its own synonyms
            if not any(f[1]["key"] == t["key"] for f in found):
                found.append((m.start(), {**t, "words": m.group(0)}))
    for m in re.finditer(r"[a-z][a-z0-9'-]+", q):
        w = m.group(0)
        if len(w) < 3 or w in STOP or any(m.start() < e and s < m.end() for s, e in taken):
            continue
        stem = re.escape(_stem(w))
        found.append((m.start(), {"key": f"word:{w}", "label": w, "rx": re.compile(rf"\b{stem}\w*", re.I),
                                  "kind": "word", "words": w}))
    found.sort(key=lambda x: x[0])
    out: list[dict] = []
    prev_end = -10
    for start, c in found:
        end = start + len(c["words"])
        if out and c["words"].lower() in QUALIFIERS and start - prev_end <= 1:
            prev_end = end
            continue
        prev_end = end
        # One subject per question: "size chhota" or "worth the price" are
        # one thing said twice, and two subjects ("camera and battery") would
        # need both in the same review. The first one asked about is used,
        # unless a later one is the problem asked about: in "does the colour
        # fade after washing" the question is about fading.
        if c["kind"] == "aspect" and any(o["kind"] == "aspect" for o in out):
            first = next(o for o in out if o["kind"] == "aspect")
            if (_COMPLAINT.search(c["words"]) and not _COMPLAINT.search(first["words"])) or \
                    (first["key"] in WEAK_TOPICS and c["key"] not in WEAK_TOPICS):
                out[out.index(first)] = c
            continue
        out.append(c)
    return out[:MAX_CONCEPTS]


def _primary(cs: list[dict]) -> dict:
    for kind in ("aspect", "word", "context"):
        for c in cs:
            if c["kind"] == kind:
                return c
    return cs[0]


def _topic_label(cs: list[dict]) -> str:
    p = _primary(cs)
    rest = [c for c in cs if c is not p]
    name = p["label"].lower() if p["kind"] != "word" else f"\"{p['words']}\""
    for c in rest:
        name += f" for {c['label'].lower()}" if c["kind"] == "context" else f" and \"{c['words']}\"" if c["kind"] == "word" else f" and {c['label'].lower()}"
    return name


def _prepare(corpus: list[dict]) -> list[dict]:
    out = []
    for c in corpus or []:
        text = " ".join(str(c.get("t") or c.get("text") or "").split())
        if not text:
            continue
        try:
            rating = float(c.get("r") if c.get("r") is not None else c.get("rating") or 0)
        except (TypeError, ValueError):
            rating = 0.0
        en = normalize_hinglish(text) if is_hinglish(text) else text
        out.append({"text": text, "en": en, "sents": sentences(en), "orig": sentences(text), "rating": rating,
                    "platform": c.get("p") or c.get("platform") or "", "w": float(c.get("w") or 1.0)})
    return out


def _figures(sents: list[str]) -> dict | None:
    """"6-8 hours", "2 days": the numbers buyers give, one per review."""
    by_unit: dict[str, list[float]] = {}
    for per_review in sents:
        seen_units = set()
        for m in _FIGURE.finditer(per_review):
            a, b = float(m.group(1)), float(m.group(2)) if m.group(2) else None
            unit = _UNITS.get(m.group(3).lower().rstrip("s"), m.group(3).lower())
            unit = _UNITS.get(unit, unit if unit.endswith("s") else unit + "s")
            if unit in seen_units or a <= 0 or a > 1000:
                continue
            seen_units.add(unit)
            by_unit.setdefault(unit, []).append((a + b) / 2 if b and b > a else a)
    if not by_unit:
        return None
    unit, vals = max(by_unit.items(), key=lambda kv: len(kv[1]))
    if len(vals) < MIN_REVIEWS:
        return None
    vals.sort()
    if len(vals) <= 5:
        lo, hi = vals[0], vals[-1]
    else:  # the middle half, so one odd number doesn't stretch the range
        qs = quantiles(vals, n=4, method="inclusive")
        lo, hi = qs[0], qs[2]
    mid = median(vals)
    fmt = lambda x: f"{round(x, 1):g}"  # noqa: E731
    text = (f"Buyers mention {fmt(lo)}–{fmt(hi)} {unit} (typically {fmt(mid)}, from {len(vals)} reviews)" if lo != hi
            else f"Buyers mention about {fmt(mid)} {unit} (from {len(vals)} reviews)")
    return {"unit": unit, "n": len(vals), "low": lo, "high": hi, "typical": mid, "text": text}


_SIZE_TOPICS = {"fine:fit", "fine:size", "aspect:size_fit"}


def _sizing(hits) -> dict | None:
    """Same rules as the result's size advice: who says small / true / large."""
    small = sum(1 for r, _ in hits if _SMALL.search(r["en"]))
    large = sum(1 for r, _ in hits if _LARGE.search(r["en"]))
    true = sum(1 for r, _ in hits if _TRUE.search(r["en"]))
    if small + large + true < MIN_REVIEWS:
        return None
    return {"small": small, "true_to_size": true, "large": large,
            "text": f"{small} say it runs small, {true} say true to size, {large} say it runs large"}


def _headline(share: float) -> str:
    if share >= 0.75:
        return "Mostly positive"
    if share >= 0.6:
        return "Mostly positive, some complaints"
    if share > 0.4:
        return "Mixed"
    if share > 0.25:
        return "Mostly negative, some praise"
    return "Mostly negative"


def suggestions(reviews: list[dict], category: str, k: int = 6) -> list[str]:
    """Topics buyers of this product talk about enough to answer."""
    counts = []
    for key, label, words in FINE.get(category, FINE["general"]):
        rx = _rx(words)
        n = sum(1 for r in reviews if any(rx.search(s) for s in r["sents"]))
        if n >= MIN_REVIEWS:
            counts.append((n, label))
    for key in ("value", "durability", "delivery"):
        rx = _rx(ASPECTS[key]["words"])
        n = sum(1 for r in reviews if any(rx.search(s) for s in r["sents"]))
        if n >= MIN_REVIEWS:
            counts.append((n, ASPECTS[key]["label"]))
    return [label for _, label in sorted(counts, reverse=True)[:k]]


def answer(question: str, corpus: list[dict], category: str = "general", trace: bool = False) -> dict:
    """[trace] adds every counted review with its stance (for eval/, not the API)."""
    question = (question or "").strip()[:200]
    category = category if category in FINE else "general"
    reviews = _prepare(corpus)
    total = len(reviews)
    base = {"question": question, "status": "unclear", "topic": "", "headline": "", "answer": "", "mentions": 0,
            "total": total, "positive_share": None, "positive": 0, "negative": 0, "neutral": 0, "figures": None, "sizing": None,
            "quotes": {"positive": [], "negative": []}, "note": "", "suggestions": suggestions(reviews, category),
            "basis": "HTH only counts and quotes what buyers wrote. It doesn't guess."}
    cs = concepts(question, category)
    if not cs:
        return {**base, "headline": "Ask about one thing",
                "answer": "Ask about something specific, like " + (" or ".join(base["suggestions"][:2]).lower() or "the quality") + "."}
    primary = _primary(cs)

    def matching(need: list[dict]):
        hits = []
        for r in reviews:
            if all(any(c["rx"].search(s) for s in r["sents"]) for c in need):
                about = [i for i, s in enumerate(r["sents"]) if primary["rx"].search(s)] or \
                        [i for i, s in enumerate(r["sents"]) if any(c["rx"].search(s) for c in need)]
                hits.append((r, about))
        return hits

    hits = matching(cs)
    topic = _topic_label(cs)
    note = ""
    if len(hits) < MIN_REVIEWS and len(cs) > 1:
        alone = matching([primary])
        if len(alone) > len(hits):
            general = _topic_label([primary])
            note = (f"{'No' if not hits else f'Only {len(hits)}'} review{'s mention' if len(hits) != 1 else ' mentions'} "
                    f"{topic}, so this is about {general} in general.")
            hits, topic = alone, general

    def quote(r, idxs):
        """The buyer's own words about the topic (the matching part of the
        sentence, so a praise quote doesn't open with another complaint)."""
        aligned = len(r["orig"]) == len(r["sents"])
        parts = []
        for i in idxs[:2]:
            s = r["orig"][i] if aligned else r["sents"][i]
            parts.append(about(s, primary["rx"]) if aligned or not r["text"] else s)
        return {"text": _quote(" ".join(parts), 200), "rating": r["rating"], "platform": r["platform"]}

    if not hits:
        return {**base, "status": "none", "topic": topic, "headline": "Buyers don't talk about this",
                "answer": f"None of the {total} reviews mention {topic}."
                + (" Try asking about " + ", ".join(s.lower() for s in base["suggestions"][:3]) + "." if base["suggestions"] else "")}

    pos, neg, neu = [], [], []
    for r, idxs in hits:
        score = sum(topic_polarity(r["sents"][i], primary["rx"], r["rating"]) for i in idxs)
        (pos if score > 0 else neg if score < 0 else neu).append((r, idxs))
    q_pos = [quote(r, i) for r, i in sorted(pos, key=lambda x: -x[0]["w"] * len(x[0]["text"]))[:4]]
    q_neg = [quote(r, i) for r, i in sorted(neg, key=lambda x: -len(x[0]["text"]))[:4]]
    q_neu = [quote(r, i) for r, i in neu[:2]]
    if trace:
        base["trace"] = [{"text": quote(r, i)["text"], "rating": r["rating"], "stance": st}
                         for st, group in (("positive", pos), ("negative", neg), ("neutral", neu)) for r, i in group]
    base.update(topic=topic, mentions=len(hits), positive=len(pos), negative=len(neg), neutral=len(neu), note=note,
                quotes={"positive": q_pos, "negative": q_neg})

    if primary["key"] in _SIZE_TOPICS and category in ("clothing", "footwear", "general"):
        base["sizing"] = _sizing(hits)
    if len(pos) + len(neg) < MIN_OPINIONS:
        everyone = [quote(r, i) for r, i in hits[:6]]
        return {**base, "status": "few", "headline": "Too few buyers mention this",
                "answer": f"Only {len(hits)} of {total} reviews mention {topic}, which isn't enough to say how most buyers find it. "
                          "Here is what they wrote.",
                "quotes": {"positive": [], "negative": [], "all": everyone}}

    wp, wn = sum(r["w"] for r, _ in pos), sum(r["w"] for r, _ in neg)
    figures = _figures([" ".join(r["sents"][i] for i in idxs) for r, idxs in hits]) \
        if _HOW_MUCH.search(question) or primary["key"] in ("fine:battery", "fine:charging") else None
    if wp + wn == 0:
        return {**base, "status": "answer", "headline": "No clear opinion", "figures": figures,
                "answer": f"{len(hits)} reviews mention {topic} without saying whether it's good or bad.",
                "quotes": {"positive": q_neu, "negative": []}}
    share = wp / (wp + wn)
    pct = round(share * 100)
    happy = f"About {pct}% of buyers who mention {topic} are happy with it" if share >= 0.5 else \
        f"About {100 - pct}% of buyers who mention {topic} complain about it"
    return {**base, "status": "answer", "headline": _headline(share), "positive_share": round(share, 3),
            "figures": figures, "answer": f"{happy} ({len(hits)} of {total} reviews mention it)."}


def corpus_of(reviews: list[dict], limit: int = 400) -> list[dict]:
    """The reviews behind a result, small enough to keep with it, so questions
    can be asked later (also from history)."""
    return [{"t": r["text"][:700], "r": r["rating"], "p": r["platform"], "w": round(r.get("w", 1.0), 3),
             **({"s": r["sample"]} if r.get("sample") else {})} for r in reviews[:limit]]


__all__ = ["answer", "concepts", "corpus_of", "qa_polarity", "suggestions", "CATEGORY_LABELS"]
