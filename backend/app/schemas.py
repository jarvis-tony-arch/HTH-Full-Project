from pydantic import BaseModel, ConfigDict, Field
from typing import Any, Dict, List, Optional
from datetime import datetime

class AnalyzeRequest(BaseModel):
    text: str
    language: Optional[str] = None

class IssueDetail(BaseModel):
    intent: str        # Changed from 'issue' to 'intent'
    display: str       # Added this
    department: str
    confidence: float
    matched_count: int # Added this

class AnalyzeResponse(BaseModel):
    original_text: str
    processed_text: str
    detected_language: str
    detected_language_name: str
    hinglish_detected: bool
    issues: List[IssueDetail]
    departments: List[str]
    urgency: str
    sentiment: str
    confidence: float
    xai_reasons: List[str]  # Changed from 'explanations' to 'xai_reasons'
    missing_info: List[str] # Added this
    follow_up_questions: List[str]
    translated_text: Optional[str] = None

class TicketCreate(BaseModel):
    ticket_id: str
    raw_query: str
    ai_title: str
    ai_summary: str
    urgency: str
    sentiment: str
    confidence: float
    issues: List[str]
    departments: List[str]

class TicketResponse(TicketCreate):
    status: str


# ─── Resolve (pivot) schemas ──────────────────────────
# These mirror the dicts built in services/resolve_service.py exactly.
# extra="forbid" makes any drift between the two fail loudly.

class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ResolveRequest(BaseModel):
    text: str
    section: Optional[str] = None
    company: Optional[str] = None
    issue_type: Optional[str] = None


class Contact(_Strict):
    kind: str                      # phone | email | url | whatsapp | none
    label: str
    value: Optional[str] = None    # None when unverified -> app shows "Check the official page"
    verified: bool
    source_url: Optional[str] = None


class ResolveStep(_Strict):
    level: int
    id: str
    title: str
    instructions: str
    channel: str
    contact: Contact
    other_contacts: List[Contact]
    verified: bool
    deadline_hours: Optional[int] = None
    deadline_basis: str            # rule | default | final
    acknowledge_hours: Optional[int] = None
    is_current: bool
    is_done: bool


class Entitlement(_Strict):
    text: str
    status: str                    # owed | maybe | not_owed | info
    basis: str
    source_url: Optional[str] = None


class Complaint(_Strict):
    to: Optional[str] = None
    subject: str
    body: str


class ResolvedIssue(_Strict):
    issue_type: str
    title: str
    summary: str
    confidence: float
    xai_reasons: List[str]
    entities: Dict[str, str]
    urgency: str                   # low | medium | high
    entitlements: List[Entitlement]
    urgent_action: Optional[str] = None
    start_level: int
    start_reason: Optional[str] = None
    steps: List[ResolveStep]
    alternate_steps: List[ResolveStep]
    complaint: Complaint


class ClarificationOption(_Strict):
    label: str
    section: Optional[str] = None
    company: Optional[str] = None
    issue_type: Optional[str] = None


class ResolveResponse(_Strict):
    section: Optional[str] = None
    company: Optional[str] = None
    company_name: Optional[str] = None
    company_confidence: float
    needs_clarification: bool
    clarification_question: Optional[str] = None
    clarification_options: List[ClarificationOption]
    issues: List[ResolvedIssue]


class SectionCompany(_Strict):
    id: str
    name: str
    initial: str


class SectionIssue(_Strict):
    id: str
    title: str


class Section(_Strict):
    id: str
    title: str
    subtitle: str
    examples: List[str]
    companies: List[SectionCompany]
    issues: List[SectionIssue]


class SectionsResponse(_Strict):
    sections: List[Section]
    last_verified: str

# ─── Review analyser: product matching + independent opinions ──────────
class ListingIn(BaseModel):
    platform: str = ""
    title: str = ""
    brand: Optional[str] = ""
    model: Optional[str] = ""
    url: Optional[str] = ""
    price: Optional[float] = None
    rating: Optional[float] = None
    rating_count: Optional[int] = None
    image: Optional[str] = ""
    sponsored: Optional[bool] = False


class MatchRequest(BaseModel):
    product: ListingIn
    candidates: List[ListingIn] = []


class MatchResult(BaseModel):
    decision: str  # match | possible | no_match
    confidence: float
    reasons: List[str]
    parts: Dict[str, float]
    candidate: ListingIn


class MatchResponse(BaseModel):
    results: List[MatchResult]
    summary: str
    query: str


class OpinionsRequest(BaseModel):
    query: str


class OpinionItem(BaseModel):
    source: str
    title: str
    text: str = ""
    channel: str = ""
    published: str = ""
    url: str
    comments: List[str] = []


class OpinionSource(BaseModel):
    configured: bool
    items: List[OpinionItem] = []
    error: Optional[str] = None


class OpinionsResponse(BaseModel):
    query: str
    youtube: OpinionSource


class ReviewSourceIn(BaseModel):
    platform: str
    url: Optional[str] = ""
    meta: Optional[Dict[str, Any]] = None
    note: Optional[str] = ""
    reviews: List[Dict[str, Any]] = []


class AnalyzeReviewsRequest(BaseModel):
    product: Dict[str, Any] = {}
    sources: List[ReviewSourceIn] = []
    listings: List[Dict[str, Any]] = []
    opinions: Optional[Dict[str, Any]] = None
    collected_at: Optional[str] = None


class AnalyzeReviewsResponse(BaseModel):
    product: Dict[str, Any]
    reviews_analysed: int
    stats: Dict[str, Any]
    verdict: Dict[str, Any]
    confidence: Dict[str, Any]
    not_as_shown: Dict[str, Any]
    aspects: Dict[str, Any]
    trust: Dict[str, Any]
    trend: Dict[str, Any]
    cross_platform: Dict[str, Any]
    size_advice: Optional[Dict[str, Any]] = None
    quotes: List[Dict[str, Any]]
    # Deeper reading (review_insights.py); optional so older clients and
    # saved results still validate.
    category: Optional[Dict[str, Any]] = None
    details: List[Dict[str, Any]] = []
    problems: List[Dict[str, Any]] = []
    sampling: Optional[Dict[str, Any]] = None
    price: Optional[Dict[str, Any]] = None
    corpus: List[Dict[str, Any]] = []
    survey: List[Dict[str, Any]] = []
    # Not signed in: free checks left after this one (None when signed in).
    free_checks_left: Optional[int] = None


class AskReviewsRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=200)
    corpus: List[Dict[str, Any]] = Field(default_factory=list, max_length=600)
    category: str = "general"


class AskReviewsResponse(BaseModel):
    question: str
    status: str            # answer | few | none | unclear
    topic: str
    headline: str
    answer: str
    mentions: int
    total: int
    positive_share: Optional[float] = None
    positive: int = 0
    negative: int = 0
    neutral: int = 0
    figures: Optional[Dict[str, Any]] = None
    sizing: Optional[Dict[str, Any]] = None
    quotes: Dict[str, Any]
    note: str = ""
    suggestions: List[str] = []
    basis: str = ""


# ─── Accounts ───────────────────────────────────────────────────────────
class SignupRequest(BaseModel):
    name: str
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: int
    name: str
    email: str


class AuthResponse(BaseModel):
    token: str
    user: UserOut


class SavedCheckIn(BaseModel):
    key: str
    result: Dict[str, Any]
    demo: bool = False
    checked_at: Optional[datetime] = None


class SavedCheckOut(BaseModel):
    key: str
    title: str
    platform: str
    verdict_label: str
    verdict_color: str
    demo: bool
    checked_at: datetime
    result: Dict[str, Any]


# ─── Watchlist ──────────────────────────────────────────────────────────
class WatchIn(BaseModel):
    key: str = Field(..., max_length=120)
    url: str = Field(..., max_length=1000)
    title: str = Field("", max_length=300)
    platform: str = Field("", max_length=30)
    image: str = Field("", max_length=1000)
    category: str = Field("general", max_length=30)
    start_price: Optional[float] = None
    baseline: Dict[str, float] = {}


class WatchOut(WatchIn):
    created_at: datetime


class WatchCheckRequest(BaseModel):
    product: Dict[str, Any]
    reviews: List[Dict[str, Any]] = Field(default_factory=list, max_length=200)
    category: str = "general"
    baseline: Dict[str, float] = {}
    alert_price: Optional[float] = None


# ─── price history (GET /products/.../price-history) ──────────────────
class PricePoint(BaseModel):
    date: str          # IST day, "2026-12-02"
    price: float       # lowest price seen that day


class PriceObservationOut(BaseModel):
    observed_at: datetime   # UTC
    price: float
    source: str        # check | listing | watch


class PriceLow(BaseModel):
    price: float
    date: str


class LatestPrice(BaseModel):
    price: float
    observed_at: datetime


class PriceHistoryOut(BaseModel):
    key: str
    platform: str
    window_days: int
    status: str        # unknown | collecting | stable | lowest | below_usual | above_usual | usual
    advice: Optional[str] = None    # good_time | fair | wait
    headline: str
    detail: str
    latest: Optional[LatestPrice] = None
    typical: Optional[float] = None  # median of daily lows; null until enough data
    lowest: Optional[PriceLow] = None
    highest: Optional[float] = None
    days_seen: int
    since: Optional[str] = None
    history: List[PricePoint]
    observations: List[PriceObservationOut]
    note: str
