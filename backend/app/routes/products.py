"""Read-only price history for the HTH Insights dashboard.

Two ways to ask for the same thing:
  GET /products/{product_key}/price-history   key already known ("flipkart:ACCHGG7NBBMK5GGJ")
  GET /products/price-history?url=<product url>   the server works out the key with
      product_key(), so clients never copy the URL rules

Sign-in is required: prices aren't personal, but the list of keys shows what
HTH users check, and an open endpoint is easy to scrape.
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import UserDB
from app.routes.auth import current_user
from app.schemas import PriceHistoryOut
from app.services import price_service
from app.services.product_keys import product_key

router = APIRouter(tags=["products"])


@router.get("/products/price-history", response_model=PriceHistoryOut)
def price_history_for_url(url: str = Query(..., max_length=1000),
                          _user: UserDB = Depends(current_user), db: Session = Depends(get_db)):
    """Price history for a product page URL."""
    key = product_key(url)
    if not key:
        raise HTTPException(status_code=422, detail="That isn't a product page on a shop HTH knows")
    return price_service.price_history(db, key)


@router.get("/products/{key}/price-history", response_model=PriceHistoryOut)
def price_history_for_key(key: str, _user: UserDB = Depends(current_user), db: Session = Depends(get_db)):
    """Price history for a "platform:id" product key."""
    valid = price_service.valid_key(key)
    if not valid:
        raise HTTPException(status_code=422, detail='Product key must look like "flipkart:ACCHGG7NBBMK5GGJ"')
    return price_service.price_history(db, valid)
