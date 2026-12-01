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
