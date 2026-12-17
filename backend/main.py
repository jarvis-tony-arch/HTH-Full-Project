from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes.analyze import router as analyze_router
from app.routes.tickets import router as tickets_router
from app.routes.resolve import router as resolve_router
from app.routes.reviews import router as reviews_router
from app.routes.auth import router as auth_router
from app.routes.watch import router as watch_router
from app.routes.products import router as products_router
from app.cors import ALLOWED_HEADERS, ALLOWED_METHODS, allowed_origins
from app.database import engine, Base

# Create the database tables automatically on startup
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="HTH Support AI",
    version="2.0.0",
    description="Multilingual Smart Customer Support Intelligence"
)

# Browsers only; the app and the extension aren't affected (see app/cors.py).
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins(),
    allow_methods=ALLOWED_METHODS,
    allow_headers=ALLOWED_HEADERS,
)

app.include_router(analyze_router)
app.include_router(tickets_router)
app.include_router(resolve_router)
app.include_router(reviews_router)
app.include_router(auth_router)
app.include_router(watch_router)
app.include_router(products_router)

@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "HTH NLP Backend",
        "version": "2.0.0",
        "features": [
            "multi-label classification",
            "multilingual support",
            "entity extraction",
            "urgency detection",
            "sentiment analysis",
            "confidence-aware routing",
            "explainable AI",
            "proactive follow-up"
        ]
    }

@app.get("/languages")
async def supported_languages():
    from app.services.language_service import SUPPORTED_LANGUAGES
    return {"supported_languages": SUPPORTED_LANGUAGES}