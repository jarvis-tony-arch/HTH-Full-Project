"""Sign up, log in, and the signed-in user's saved checks.

The app sends "Authorization: Bearer <token>" on every account request.
"""
from datetime import datetime

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import SavedCheckDB, UserDB, WatchDB
from app.schemas import AuthResponse, LoginRequest, SavedCheckIn, SavedCheckOut, SignupRequest, UserOut
from app.services.auth_service import (
    clean_email,
    hash_password,
    make_token,
    problem_with_signup,
    read_token,
    verify_password,
)

router = APIRouter(tags=["Accounts"])

MAX_SAVED = 200  # newest checks kept per account


def _user_out(u: UserDB) -> UserOut:
    return UserOut(id=u.id, name=u.name, email=u.email)


def current_user(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> UserDB:
    token = (authorization or "").removeprefix("Bearer ").strip()
    uid = read_token(token) if token else None
    user = db.get(UserDB, uid) if uid else None
    if user is None:
        raise HTTPException(status_code=401, detail="Please sign in again")
    return user


@router.post("/auth/signup", response_model=AuthResponse)
def signup(req: SignupRequest, db: Session = Depends(get_db)):
    """Create an account. The password is stored only as a salted hash."""
    problem = problem_with_signup(req.name, req.email, req.password)
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    user = UserDB(email=clean_email(req.email), name=req.name.strip(), password_hash=hash_password(req.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists. Please sign in.")
    db.refresh(user)
    return AuthResponse(token=make_token(user.id), user=_user_out(user))


@router.post("/auth/login", response_model=AuthResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(UserDB).filter(UserDB.email == clean_email(req.email)).first()
    # Same message either way, so the form doesn't reveal which emails exist.
    if user is None or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is wrong")
    return AuthResponse(token=make_token(user.id), user=_user_out(user))


@router.get("/auth/me", response_model=UserOut)
def me(user: UserDB = Depends(current_user)):
    return _user_out(user)


@router.delete("/auth/me")
def delete_account(user: UserDB = Depends(current_user), db: Session = Depends(get_db)):
    """Delete the account and every check and watched product saved with it."""
    db.query(SavedCheckDB).filter(SavedCheckDB.user_id == user.id).delete()
    db.query(WatchDB).filter(WatchDB.user_id == user.id).delete()
    db.delete(user)
    db.commit()
    return {"deleted": True}


def _check_out(c: SavedCheckDB) -> SavedCheckOut:
    return SavedCheckOut(
        key=c.key, title=c.title or "", platform=c.platform or "", verdict_label=c.verdict_label or "",
        verdict_color=c.verdict_color or "", demo=bool(c.demo), checked_at=c.checked_at, result=c.result,
    )


@router.get("/me/checks", response_model=list[SavedCheckOut])
def list_checks(user: UserDB = Depends(current_user), db: Session = Depends(get_db)):
    rows = (db.query(SavedCheckDB).filter(SavedCheckDB.user_id == user.id)
            .order_by(SavedCheckDB.checked_at.desc()).limit(MAX_SAVED).all())
    return [_check_out(c) for c in rows]


@router.put("/me/checks", response_model=SavedCheckOut)
def save_check(req: SavedCheckIn, user: UserDB = Depends(current_user), db: Session = Depends(get_db)):
    """Save (or update) one checked product for this account."""
    key = req.key.strip()[:120]
    if not key:
        raise HTTPException(status_code=422, detail="Missing product key")
    product = req.result.get("product") or {}
    verdict = req.result.get("verdict") or {}
    row = db.query(SavedCheckDB).filter(SavedCheckDB.user_id == user.id, SavedCheckDB.key == key).first()
    if row is None:
        row = SavedCheckDB(user_id=user.id, key=key)
        db.add(row)
    row.title = str(product.get("title") or "")[:300]
    row.platform = str(product.get("platform") or "")[:30]
    row.verdict_label = str(verdict.get("label") or "")[:60]
    row.verdict_color = str(verdict.get("color") or "")[:20]
    row.demo = req.demo
    row.result = req.result
    row.checked_at = (req.checked_at.replace(tzinfo=None) if req.checked_at else datetime.utcnow())
    db.commit()
    # Keep only the newest MAX_SAVED checks per account.
    old = (db.query(SavedCheckDB.id).filter(SavedCheckDB.user_id == user.id)
           .order_by(SavedCheckDB.checked_at.desc()).offset(MAX_SAVED).all())
    if old:
        db.query(SavedCheckDB).filter(SavedCheckDB.id.in_([o.id for o in old])).delete(synchronize_session=False)
        db.commit()
    db.refresh(row)
    return _check_out(row)


@router.delete("/me/checks/{key}")
def delete_check(key: str, user: UserDB = Depends(current_user), db: Session = Depends(get_db)):
    db.query(SavedCheckDB).filter(SavedCheckDB.user_id == user.id, SavedCheckDB.key == key).delete()
    db.commit()
    return {"deleted": True}
