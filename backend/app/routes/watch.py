"""Watched products: the account's watchlist, and the daily check the phone
runs for each watched product."""
import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import UserDB, WatchDB
from app.routes.auth import current_user
from app.schemas import WatchCheckRequest, WatchIn, WatchOut
from app.services import watch_service
from app.services.product_keys import product_key

router = APIRouter(tags=["Watchlist"])
log = logging.getLogger(__name__)

MAX_WATCHES = 20


def _out(w: WatchDB) -> WatchOut:
    return WatchOut(key=w.key, url=w.url, title=w.title or "", platform=w.platform or "", image=w.image or "",
                    category=w.category or "general", start_price=w.start_price, baseline=w.baseline or {},
                    created_at=w.created_at)


@router.get("/me/watch", response_model=list[WatchOut])
def list_watches(user: UserDB = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.query(WatchDB).filter(WatchDB.user_id == user.id).order_by(WatchDB.created_at.desc()).all()
    return [_out(w) for w in rows]


@router.put("/me/watch", response_model=WatchOut)
def save_watch(req: WatchIn, user: UserDB = Depends(current_user), db: Session = Depends(get_db)):
    key = product_key(req.url)
    if key is None or key != req.key:
        raise HTTPException(status_code=422, detail="That isn't a product link HTH can watch")
    row = db.query(WatchDB).filter(WatchDB.user_id == user.id, WatchDB.key == key).first()
    if row is None:
        if db.query(WatchDB).filter(WatchDB.user_id == user.id).count() >= MAX_WATCHES:
            raise HTTPException(status_code=409, detail=f"You can watch up to {MAX_WATCHES} products. Remove one first.")
        row = WatchDB(user_id=user.id, key=key)
        db.add(row)
    row.url = req.url[:1000]
    row.title = req.title[:300]
    row.platform = req.platform[:30]
    row.image = req.image[:1000]
    row.category = req.category[:30]
    row.start_price = req.start_price
    row.baseline = req.baseline
    db.commit()
    db.refresh(row)
    return _out(row)


@router.delete("/me/watch/{key}")
def delete_watch(key: str, user: UserDB = Depends(current_user), db: Session = Depends(get_db)):
    db.query(WatchDB).filter(WatchDB.user_id == user.id, WatchDB.key == key).delete()
    db.commit()
    return {"deleted": True}


@router.post("/watch-check")
def watch_check(req: WatchCheckRequest, db: Session = Depends(get_db)):
    """One watched product, re-read on the phone: record its price and say
    whether the price dropped or new reviews report a serious fault."""
    payload = req.model_dump()
    try:
        return watch_service.check(db, payload)
    except Exception:  # noqa: BLE001  (the database must never stop the check)
        log.exception("watch check: database step failed")
        db.rollback()
        return watch_service.check(None, payload)
