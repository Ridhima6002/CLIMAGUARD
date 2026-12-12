"""
CLIMAGUARD — FastAPI Application Entry Point
"""
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.database import create_all_tables
from app.api.v1.routes.weather import router as weather_router
from app.api.v1.routes.incidents import router as incidents_router
from app.api.v1.routes.incidents_admin import router as incidents_admin_router
from app.api.v1.routes.alerts import router as alerts_router
from app.api.v1.routes.facilities import router as facilities_router
from app.api.v1.routes.responders import router as responders_router
from app.api.v1.routes.auth import router as auth_router
from app.api.v1.routes.analytics import router as analytics_router
from app.api.v1.routes.telegram import router as telegram_router
from app.api.v1.routes.telegram import handle_telegram_update as telegram_handler
from app.services.telegram_poller import telegram_delivery

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.DEBUG if settings.APP_DEBUG else logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("climaguard")

# Suppress httpx request logs — they would include the Telegram bot token in the URL
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

# Safety net: scrub bot tokens / secrets from every log record, whatever its source
from app.core.redaction import install_log_redaction  # noqa: E402
install_log_redaction()


# ---------------------------------------------------------------------------
# Lifespan
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(f"Starting CLIMAGUARD backend v{settings.APP_VERSION} [{settings.APP_ENV}]")

    # Create tables (use Alembic in production)
    try:
        await create_all_tables()
        logger.info("Database tables ready.")
    except Exception as e:
        logger.warning(f"Database initialisation warning: {e}")

    # Telegram delivery (long polling in local development). Runs as a background
    # task that never blocks or fails startup; see app/services/telegram_poller.py.
    telegram_delivery.configure(telegram_handler)
    telegram_delivery.start()

    yield

    logger.info("CLIMAGUARD backend shutting down.")
    await telegram_delivery.stop()


# ---------------------------------------------------------------------------
# App
# ---------------------------------------------------------------------------
app = FastAPI(
    title="CLIMAGUARD API",
    description=(
        "Climate Intelligence, Early Warning & Community Resilience Network. "
        "Pilot city: Mumbai, Maharashtra, India."
    ),
    version=settings.APP_VERSION,
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

# ---------------------------------------------------------------------------
# Middleware
# ---------------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(GZipMiddleware, minimum_size=1000)


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
app.include_router(weather_router, prefix="/api/v1")
app.include_router(incidents_router, prefix="/api/v1")
app.include_router(incidents_admin_router, prefix="/api/v1")
app.include_router(alerts_router, prefix="/api/v1")
app.include_router(facilities_router, prefix="/api/v1")
app.include_router(responders_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(analytics_router, prefix="/api/v1")
app.include_router(telegram_router, prefix="/api/v1")


# ---------------------------------------------------------------------------
# Health check
# ---------------------------------------------------------------------------
@app.get("/api/health", tags=["health"])
async def health_check():
    return {
        "status": "ok",
        "version": settings.APP_VERSION,
        "environment": settings.APP_ENV,
        "app": settings.APP_NAME,
        "disclaimer": (
            "This is a development/prototype build. "
            "Risk assessments are not validated scientific predictions or official warnings."
        ),
    }


@app.get("/api/v1/info", tags=["info"])
async def api_info():
    return {
        "name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "pilot_city": settings.DEFAULT_CITY_NAME,
        "default_location": {
            "lat": settings.DEFAULT_CITY_LAT,
            "lng": settings.DEFAULT_CITY_LNG,
        },
        "implemented_routes": [
            "GET  /api/v1/weather/current",
            "GET  /api/v1/weather/risk",
            "POST /api/v1/incidents/",
            "GET  /api/v1/incidents/track/{reference_code}",
            "GET  /api/v1/incidents/admin/list",
            "GET  /api/v1/incidents/admin/{id}",
            "PATCH /api/v1/incidents/admin/{id}/status",
            "POST /api/v1/incidents/admin/{id}/assign",
            "GET  /api/v1/alerts/",
            "GET  /api/v1/alerts/{id}",
            "POST /api/v1/alerts/",
            "PATCH /api/v1/alerts/{id}/status",
            "GET  /api/v1/facilities/",
            "GET  /api/v1/facilities/{id}",
            "POST /api/v1/facilities/",
            "PATCH /api/v1/facilities/{id}/status",
            "GET  /api/v1/responders/my/assignments",
            "POST /api/v1/responders/assignments/{id}/accept",
            "POST /api/v1/responders/assignments/{id}/decline",
            "POST /api/v1/responders/assignments/{id}/update",
            "POST /api/v1/auth/register",
            "POST /api/v1/auth/login",
            "GET  /api/v1/auth/me",
        ],
        "planned_routes": [
            "POST /api/v1/auth/login",
            "GET /api/v1/alerts",
            "GET /api/v1/facilities",
            "GET /api/v1/map/layers",
            "GET /api/v1/simulations",
            "GET /api/v1/analytics",
            "POST /api/v1/assistant/chat",
        ],
    }


# ---------------------------------------------------------------------------
# Global error handlers
# ---------------------------------------------------------------------------
@app.exception_handler(Exception)
async def generic_exception_handler(request, exc: Exception):
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={
            "error": "Internal server error",
            "message": "An unexpected error occurred. Please try again.",
        },
    )
