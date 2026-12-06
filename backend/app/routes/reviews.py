import json
import logging
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db

from app.schemas import (AnalyzeReviewsRequest, AnalyzeReviewsResponse, AskReviewsRequest, AskReviewsResponse,
                         MatchRequest, MatchResponse, OpinionsRequest, OpinionsResponse)
from app.services.review_analyzer import analyze_reviews
from app.services.opinions_service import independent_opinions
from app.services.product_matcher import match_products, search_query
from app.services import free_checks, price_service, review_qa
from app.services.auth_service import read_token

log = logging.getLogger(__name__)

router = APIRouter()

_SELECTORS = Path(__file__).resolve().parent.parent / "data" / "review_selectors.json"


@lru_cache(maxsize=1)
def _selectors() -> dict:
    return json.loads(_SELECTORS.read_text(encoding="utf-8"))


@router.get("/review-selectors")
def review_selectors():
    """Page selectors the app uses to read reviews on the phone. Bumping
    "version" here lets a layout change be fixed without a new APK."""
    return _selectors()


@router.post("/search-query")
def make_search_query(product: dict):
    """Short store-search query for a product (brand + model words)."""
    return {"query": search_query(product)}


@router.post("/match-products", response_model=MatchResponse)
def match(request: MatchRequest):
    """Which of these listings on other shops are the same product?"""
    product = request.product.model_dump()
    cands = [c.model_dump() for c in request.candidates if c.title and c.url]
    out = match_products(product, cands)
    return {**out, "query": search_query(product)}


@router.post("/independent-opinions", response_model=OpinionsResponse)
def opinions(request: OpinionsRequest):
    """YouTube through its official API (key in an env var)."""
    return independent_opinions(request.query)


@router.post("/analyze-reviews", response_model=AnalyzeReviewsResponse)
def analyze(request: AnalyzeReviewsRequest, db: Session = Depends(get_db),
            authorization: str | None = Header(default=None),
            x_hth_guest: str | None = Header(default=None)):
    """Verdict, aspects, "not as shown", trust, trend, cross-shop comparison
    and price check for the reviews the phone collected. Sync def: runs in a
    worker thread.

    Signed in ("Authorization: Bearer <token>"): unlimited. Not signed in
    ("X-HTH-Guest: <install id>"): free_checks.FREE_CHECKS different products,
    then 403 with code "signin_required"."""
    payload = request.model_dump()
    token = (authorization or "").removeprefix("Bearer ").strip()
    guest = None if token and read_token(token) else free_checks.guest_id(x_hth_guest)
    key = free_checks.check_key(payload)
    if guest and not free_checks.allowed(db, guest, key):
        raise HTTPException(status_code=403, detail={
            "code": "signin_required",
            "message": f"You've used your {free_checks.FREE_CHECKS} free checks. Sign in (it's free) to keep checking.",
            "free_checks": free_checks.FREE_CHECKS,
        })
    result = analyze_reviews(payload)
    result["price"] = _price_check(db, payload, result)
    if guest:
        result["free_checks_left"] = free_checks.record(db, guest, key, free_checks.counts(result))
    return result


def _price_check(db: Session, payload: dict, result: dict) -> dict:
    """The verdict never depends on the database: if it can't be reached,
    the price check still shows today's price and says it's still learning."""
    try:
        return price_service.price_check(db, payload, result)
    except Exception:  # noqa: BLE001
        log.exception("price check failed")
        db.rollback()
        return price_service.price_check(None, payload, result)


@router.post("/ask-reviews", response_model=AskReviewsResponse)
def ask(request: AskReviewsRequest):
    """Answer a question about the product from its reviews: counts and the
    buyers' own words only, and "not enough" when few buyers mention it."""
    return review_qa.answer(request.question, request.corpus, request.category)
