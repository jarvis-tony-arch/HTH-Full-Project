"""AJIO-style products: few written reviews, many star ratings, and the shop's
buyer survey. Uses the real AJIO shirt the app collected (eval/data), with the
survey exactly as AJIO's page shows it for that shirt."""
import copy
import json
from pathlib import Path

import pytest

from app.services import review_analyzer as ra
from app.services import shop_survey as ss

AJIO = json.loads((Path(__file__).parent.parent / "eval" / "data" / "ajio_444007099_navy.json").read_text(encoding="utf-8"))
SURVEY = [
    {"question": "How was the Product fit?", "answers": [
        {"text": "Perfect", "share": 0.70}, {"text": "Loose", "share": 0.05}, {"text": "Tight", "share": 0.23},
        {"text": "Too Loose", "share": 0.0}, {"text": "Too Tight", "share": 0.0}]},
    {"question": "How was the Product Quality?", "answers": [
        {"text": "Excellent", "share": 0.30}, {"text": "Very Good", "share": 0.17}, {"text": "Average", "share": 0.30},
        {"text": "Bad", "share": 0.04}, {"text": "Very Bad", "share": 0.17}]},
]


def ajio(survey=True, count=24, rating_count=None):
    d = copy.deepcopy(AJIO)
    m = d["sources"][0]["meta"]
    if survey:
        m["survey"], m["survey_count"] = SURVEY, count
    if rating_count is not None:
        m["rating_count"] = rating_count
    return d


# ─── the survey ───────────────────────────────────────────────────────
def test_survey_is_read_with_its_kind_and_size():
    s = ss.buyer_survey(ajio()["sources"])
    assert [(q["kind"], q["count"], q["counts"]) for q in s] == [("fit", 24, True), ("quality", 24, True)]


def test_fit_advice_from_the_survey():
    f = ss.fit_advice(ss.buyer_survey(ajio()["sources"]))
    assert f["advice"] == "Most buyers say it fits well (70%), but 23% found it tight: if you're between sizes, go one size up."
    assert f["detail"] == "AJIO survey of 24 buyers: Perfect 70% · Loose 5% · Tight 23%"


@pytest.mark.parametrize("perfect,tight,loose,start", [
    (0.85, 0.10, 0.05, "Most buyers say it fits well (85%)."),
    (0.30, 0.60, 0.10, "Runs small: 60% of buyers found it tight"),
    (0.30, 0.10, 0.60, "Runs large: 60% of buyers found it loose"),
    (0.40, 0.30, 0.30, "Buyers are split on fit"),
])
def test_fit_advice_cases(perfect, tight, loose, start):
    s = [{"kind": "fit", "counts": True, "count": 30, "shop": "AJIO", "question": "fit", "answers": [
        {"text": "Perfect", "share": perfect}, {"text": "Tight", "share": tight}, {"text": "Loose", "share": loose}]}]
    assert ss.fit_advice(s)["advice"].startswith(start)


def test_quality_split_and_reason():
    s = ss.buyer_survey(ajio()["sources"])
    q = ss.quality_split(s)
    assert q["good"] == pytest.approx(0.47) and q["bad"] == pytest.approx(0.21)
    delta, why = ss.survey_reasons(s)
    assert delta < 0 and why == ["21% of 24 buyers who answered AJIO's survey rate the quality bad or very bad"]
    # The same unhappy buyers already gave 1-2 stars: not counted twice.
    assert ss.survey_reasons(s, low_share=0.35)[0] == 0.0


def test_a_tiny_survey_is_shown_but_not_counted():
    s = ss.buyer_survey(ajio(count=4)["sources"])
    assert s and not any(q["counts"] for q in s)
    assert ss.fit_advice(s) is None and ss.survey_reasons(s) == (0.0, [])


# ─── verdict from star ratings when written reviews are few ───────────
def test_ajio_shirt_gets_a_ratings_based_verdict():
    out = ra.analyze_reviews(ajio())
    v = out["verdict"]
    assert out["reviews_analysed"] == 2
    assert v["basis"] == "ratings" and v["score"] is not None
    # 3.2★ with 35% of buyers giving 1-2★: on HTH's usual scale that is "Avoid".
    assert v["label"] == "Avoid" and v["sentence"] == "Many buyers rate it poorly."
    assert v["reasons"][0] == "Rated 3.2★ by 68 buyers"
    assert "21% of 24 buyers who answered AJIO's survey rate the quality bad or very bad" in v["reasons"]
    assert v["reasons"][-1].startswith("Only 2 written reviews")
    assert out["confidence"]["basis"] == "ratings" and "68 buyers" in out["confidence"]["text"]
    assert out["size_advice"]["basis"] == "survey"
    assert out["trust"]["level"] == "unknown"  # 2 reviews say nothing about trust
    assert [q["kind"] for q in out["survey"]] == ["fit", "quality"]


def test_ratings_only_works_without_a_survey_too():
    v = ra.analyze_reviews(ajio(survey=False))["verdict"]
    assert v["basis"] == "ratings" and not any("survey" in r for r in v["reasons"])


def test_too_few_ratings_is_still_not_enough():
    out = ra.analyze_reviews(ajio(rating_count=30))
    assert out["verdict"]["label"] == "Not enough reviews" and out["verdict"]["score"] is None
    assert out["verdict"]["sentence"] == "Only 2 written reviews and 30 star ratings, which isn't enough to judge this product."


def test_no_written_reviews_reads_naturally():
    stars = {"listing_avg": 3.7, "listing_low": 0.24, "listing_count": 102}
    conf = ss.ratings_confidence(0, stars, [])
    assert conf["text"].startswith("No written reviews, so this verdict comes from the star ratings of 102 buyers")
    assert ss.ratings_verdict(stars, [], conf, 0)["reasons"][-1].startswith("No written reviews")


def test_a_few_ratings_can_never_make_a_good_buy():
    stars = {"listing_avg": 4.8, "listing_low": 0.02, "listing_count": 60}
    conf = ss.ratings_confidence(3, stars, [])
    v = ss.ratings_verdict(stars, [], conf, 3)
    assert conf["level"] == "low" and v["label"] == "Buy with caution"


def test_thousands_of_good_ratings_can():
    stars = {"listing_avg": 4.5, "listing_low": 0.05, "listing_count": 12000}
    conf = ss.ratings_confidence(8, stars, [])
    assert ss.ratings_verdict(stars, [], conf, 8)["label"] == "Good buy"


def test_products_with_enough_reviews_are_unchanged():
    d = json.loads((Path(__file__).parent / "data" / "myntra_1753418.json").read_text(encoding="utf-8"))
    out = ra.analyze_reviews(d)
    assert "basis" not in out["verdict"] and out["survey"] == []
