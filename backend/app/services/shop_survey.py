"""The shop's own buyer survey, and verdicts from star ratings alone.

Some shops (AJIO) ask buyers two quick questions after delivery: "How was the
product fit?" (Perfect / Tight / Loose...) and "How was the product quality?"
(Excellent ... Very Bad). Far more buyers answer those, and rate with stars,
than write a review: a shirt can have 118 ratings, 24 survey answers and 5
written reviews.

  buyer_survey     the survey as read on the phone, one entry per question,
                   with a plain summary
  fit_advice       size advice from the fit question
  quality_split    good / average / bad shares from the quality question
  ratings_verdict  when there are too few written reviews (< MIN_REVIEWS)
                   but at least MIN_RATINGS star ratings with the star split:
                   a verdict from the stars (and survey) only, which says so

Nothing here is guessed: every number is the shop's own, shown with how many
buyers it comes from.
"""
from __future__ import annotations

import re

MIN_RATINGS = 50        # star ratings needed for a ratings-based verdict
MIN_SURVEY = 10         # survey answers needed before the survey counts
SHOP_LABELS = {"amazon": "Amazon", "flipkart": "Flipkart", "myntra": "Myntra", "ajio": "AJIO", "nykaa": "Nykaa"}

_FIT_SMALL = re.compile(r"tight|small", re.I)
_FIT_LARGE = re.compile(r"loose|large|big", re.I)
_FIT_OK = re.compile(r"perfect|true|just right|as expected", re.I)
_Q_GOOD = re.compile(r"excellent|very good|good|great", re.I)
_Q_BAD = re.compile(r"bad|poor|terrible", re.I)


def _pct(x: float) -> str:
    return f"{round(x * 100)}%"


def written(n: int) -> str:
    """"No written reviews" / "Only 1 written review" / "Only 5 written reviews"."""
    return "No written reviews" if n == 0 else f"Only {n} written review{'s' if n != 1 else ''}"


def buyer_survey(sources: list[dict]) -> list[dict]:
    out = []
    for s in sources:
        m = s.get("meta") or {}
        count = m.get("survey_count")
        for q in m.get("survey") or []:
            answers = [{"text": str(a.get("text") or "").strip(), "share": float(a.get("share") or 0)}
                       for a in q.get("answers") or [] if a.get("text")]
            question = str(q.get("question") or "").strip()
            if not question or not answers or sum(a["share"] for a in answers) <= 0:
                continue
            kind = "fit" if re.search(r"\bfit", question, re.I) else "quality" if re.search(r"quality", question, re.I) else "other"
            platform = s.get("platform") or ""
            out.append({"platform": platform, "shop": SHOP_LABELS.get(platform, platform), "kind": kind,
                        "question": question, "count": int(count) if count else None, "answers": answers,
                        "counts": (count or 0) >= MIN_SURVEY})
    return out


def _of(survey: list[dict], kind: str) -> dict | None:
    return next((q for q in survey if q["kind"] == kind and q["counts"]), None)


def quality_split(survey: list[dict]) -> dict | None:
    q = _of(survey, "quality")
    if not q:
        return None
    good = sum(a["share"] for a in q["answers"] if _Q_GOOD.search(a["text"]) and not _Q_BAD.search(a["text"]))
    bad = sum(a["share"] for a in q["answers"] if _Q_BAD.search(a["text"]))
    return {"good": good, "bad": bad, "average": max(0.0, 1 - good - bad), "count": q["count"], "shop": q["shop"]}


def fit_advice(survey: list[dict]) -> dict | None:
    q = _of(survey, "fit")
    if not q:
        return None
    ok = sum(a["share"] for a in q["answers"] if _FIT_OK.search(a["text"]))
    small = sum(a["share"] for a in q["answers"] if _FIT_SMALL.search(a["text"]))
    large = sum(a["share"] for a in q["answers"] if _FIT_LARGE.search(a["text"]))
    if ok >= 0.6 and max(small, large) < 0.2:
        text = f"Most buyers say it fits well ({_pct(ok)})."
    elif ok >= 0.6:
        side = ("tight", "one size up") if small >= large else ("loose", "one size down")
        text = (f"Most buyers say it fits well ({_pct(ok)}), but {_pct(max(small, large))} found it {side[0]}: "
                f"if you're between sizes, go {side[1]}.")
    elif small >= 0.4 and small > large:
        text = f"Runs small: {_pct(small)} of buyers found it tight. Consider one size up."
    elif large >= 0.4:
        text = f"Runs large: {_pct(large)} of buyers found it loose. Consider one size down."
    else:
        text = "Buyers are split on fit. Check the size chart."
    detail = f"{q['shop']} survey of {q['count']} buyers: " + " · ".join(
        f"{a['text']} {_pct(a['share'])}" for a in q["answers"] if a["share"] > 0)
    return {"advice": text, "text": text, "basis": "survey", "detail": detail,
            "fits": round(ok, 3), "tight": round(small, 3), "loose": round(large, 3), "count": q["count"]}


def survey_reasons(survey: list[dict], low_share: float = 0.0) -> tuple[float, list[str]]:
    """Score change and plain reasons from the quality question. Unhappy
    buyers mostly also gave 1-2 stars, which already lowered the score, so
    only bad-quality answers beyond that share lower it further."""
    qs = quality_split(survey)
    if not qs:
        return 0.0, []
    who = f"{qs['count']} buyers who answered {qs['shop']}'s survey"
    if qs["bad"] >= 0.15:
        extra = max(0.0, qs["bad"] - max(0.1, low_share or 0.0))
        return -min(12.0, extra * 60), [f"{_pct(qs['bad'])} of {who} rate the quality bad or very bad"]
    if qs["good"] >= 0.6:
        return 0.0, [f"{_pct(qs['good'])} of {who} rate the quality good or excellent"]
    return 0.0, []


def ratings_only(n_reviews: int, stars: dict, min_reviews: int) -> bool:
    return n_reviews < min_reviews and (stars.get("listing_count") or 0) >= MIN_RATINGS and stars.get("listing_low") is not None


def ratings_confidence(n_reviews: int, stars: dict, survey: list[dict]) -> dict:
    count = stars["listing_count"]
    extra = " and the shop's buyer survey" if _of(survey, "quality") or _of(survey, "fit") else ""
    return {"level": "medium" if count >= 1000 else "low", "basis": "ratings",
            "text": (f"{written(n_reviews)}, so this verdict comes from the star "
                     f"ratings of {count:,} buyers{extra}. It can't say what buyers like or dislike."),
            "reasons": [f"{count:,} star ratings", f"{n_reviews} written reviews"]}


def ratings_verdict(stars: dict, survey: list[dict], conf: dict, n_reviews: int) -> dict:
    avg, low = stars["listing_avg"], stars["listing_low"]
    score = (avg - 1) / 4 * 100
    reasons = [f"Rated {avg:.1f}★ by {stars['listing_count']:,} buyers"]
    if low >= 0.15:
        reasons.append(f"{_pct(low)} of buyers gave 1–2★")
        score -= (low - 0.15) * 60
    delta, why = survey_reasons(survey, low)
    score += delta
    reasons += why
    reasons.append(f"{written(n_reviews)}, so there's no detail on what buyers like or dislike")
    score = max(0, min(100, round(score)))
    if score >= 68:
        label, color, sentence = "Good buy", "green", "Most buyers rate it well."
    elif score >= 45:
        label, color, sentence = "Buy with caution", "amber", f"Ratings are mixed: {_pct(low)} of buyers gave 1–2 stars."
    else:
        label, color, sentence = "Avoid", "red", "Many buyers rate it poorly."
    if label == "Good buy" and conf["level"] == "low":
        label, color, sentence = "Buy with caution", "amber", "Rated well, but by few buyers and with almost no written reviews."
    return {"label": label, "color": color, "score": score, "sentence": sentence, "reasons": reasons, "basis": "ratings"}
