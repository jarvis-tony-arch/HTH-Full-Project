from sqlalchemy import Column, Integer, String, Float, DateTime
from datetime import datetime
from .database import Base

class TicketDB(Base):
    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(String, unique=True, index=True)
    raw_query = Column(String)
    ai_title = Column(String)
    ai_summary = Column(String)
    urgency = Column(String)
    sentiment = Column(String)
    confidence = Column(Float)
    status = Column(String, default="NEW")
    issues = Column(String) # Stored as comma-separated
    departments = Column(String) # Stored as comma-separated
    created_at = Column(DateTime, default=datetime.utcnow)


# ─── Accounts (review analyser) ─────────────────────────────────────────
from sqlalchemy import Boolean, ForeignKey, JSON, UniqueConstraint  # noqa: E402


class UserDB(Base):
    """An HTH account: email + password (stored only as a salted hash)."""
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(254), unique=True, index=True, nullable=False)
    name = Column(String(60), nullable=False)
    password_hash = Column(String(200), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class SavedCheckDB(Base):
    """One product a user checked, with the full result, so their history
    follows them to any phone they sign in on."""
    __tablename__ = "saved_checks"
    __table_args__ = (UniqueConstraint("user_id", "key", name="uq_saved_checks_user_key"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    key = Column(String(120), nullable=False)          # e.g. "myntra_1753418"
    title = Column(String(300), default="")
    platform = Column(String(30), default="")
    verdict_label = Column(String(60), default="")
    verdict_color = Column(String(20), default="")
    demo = Column(Boolean, default=False)
    result = Column(JSON, nullable=False)
    checked_at = Column(DateTime, default=datetime.utcnow, index=True)


# ─── Prices seen on product pages (review analyser) ─────────────────────
class PriceObservationDB(Base):
    """One price shown on a shop page when someone checked the product with
    HTH (or a watched product was re-checked). Builds HTH's own history."""
    __tablename__ = "price_observations"

    id = Column(Integer, primary_key=True, index=True)
    product_key = Column(String(120), index=True, nullable=False)   # e.g. "amazon:B09N3ZNHTY"
    platform = Column(String(30), default="")
    price = Column(Float, nullable=False)
    source = Column(String(20), default="check")                    # check | listing | watch
    observed_at = Column(DateTime, default=datetime.utcnow, index=True, nullable=False)


class WatchDB(Base):
    """A product the user asked HTH to keep an eye on (price drops and new
    complaints). Kept with the account so it follows them to a new phone."""
    __tablename__ = "watches"
    __table_args__ = (UniqueConstraint("user_id", "key", name="uq_watches_user_key"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    key = Column(String(120), nullable=False)          # e.g. "flipkart:ACCHGG7NBBMK5GGJ"
    url = Column(String(1000), nullable=False)
    title = Column(String(300), default="")
    platform = Column(String(30), default="")
    image = Column(String(1000), default="")
    category = Column(String(30), default="general")
    start_price = Column(Float, nullable=True)
    baseline = Column(JSON, nullable=True)              # {problem key: share} when watching started
    created_at = Column(DateTime, default=datetime.utcnow)


# ─── Free checks before sign-in (review analyser) ───────────────────────
class GuestCheckDB(Base):
    """A product checked by someone who hasn't signed in, keyed by a random
    install id the app makes (no personal data). Three different products
    are free; after that the app asks them to sign in."""
    __tablename__ = "guest_checks"
    __table_args__ = (UniqueConstraint("guest_id", "key", name="uq_guest_checks_guest_key"),)

    id = Column(Integer, primary_key=True, index=True)
    guest_id = Column(String(64), index=True, nullable=False)
    key = Column(String(120), nullable=False)          # e.g. "amazon:B09N3ZNHTY"
    checked_at = Column(DateTime, default=datetime.utcnow)
