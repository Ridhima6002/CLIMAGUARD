"""
CLIMAGUARD Backend Configuration
Loaded from environment variables via pydantic-settings.
The .env file path is resolved relative to THIS file's directory,
so it works regardless of where uvicorn is launched from.
"""
from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Absolute path to backend/.env — works from any working directory
_ENV_FILE = Path(__file__).resolve().parent.parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",   # ignore unknown env vars silently
    )

    # App
    APP_NAME: str = "CLIMAGUARD"
    APP_ENV: str = "development"
    APP_DEBUG: bool = True
    APP_SECRET_KEY: str = "change-me-in-production"
    APP_VERSION: str = "0.1.0"

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./climaguard_demo.db"
    DATABASE_SYNC_URL: str = "sqlite:///./climaguard_demo.db"

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"
    REDIS_CACHE_TTL: int = 300

    # Celery
    CELERY_BROKER_URL: str = "redis://localhost:6379/1"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/2"

    # Auth / JWT
    JWT_SECRET_KEY: str = "change-me-jwt-secret"
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    JWT_REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    # CORS
    # Comma-separated browser origins allowed to call this API. The CORS_ORIGINS
    # environment variable REPLACES this default entirely, so include every origin
    # you need (local dev + deployed frontend) when setting it on the host.
    CORS_ORIGINS: str = (
        "http://localhost:5173,http://localhost:3000,"
        "https://climaguard-theta.vercel.app"
    )

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.strip().lower() in ("production", "prod")

    @property
    def is_development(self) -> bool:
        """Local development only (not 'test' or 'production') — the only env where auto-mode polls."""
        return self.APP_ENV.strip().lower() in ("development", "dev", "local")

    @property
    def telegram_mode(self) -> str:
        """Normalised TELEGRAM_MODE; unknown values fall back to 'auto'."""
        mode = (self.TELEGRAM_MODE or "auto").strip().lower()
        return mode if mode in ("auto", "polling", "webhook") else "auto"

    @property
    def cors_origins_list(self) -> List[str]:
        # Browsers send Origin without a trailing slash, so "https://x.app/" would never
        # match; also drop empty entries (e.g. from a trailing comma).
        return [o.strip().rstrip("/") for o in self.CORS_ORIGINS.split(",") if o.strip()]

    # Weather / data sources
    OPEN_METEO_BASE_URL: str = "https://api.open-meteo.com/v1"
    IMD_API_URL: str = ""
    IMD_API_KEY: str = ""
    NASA_EARTHDATA_USERNAME: str = ""
    NASA_EARTHDATA_PASSWORD: str = ""

    # Object storage
    S3_ENDPOINT_URL: str = "http://localhost:9000"
    S3_ACCESS_KEY: str = "minioadmin"
    S3_SECRET_KEY: str = "minioadmin"
    S3_BUCKET_EVIDENCE: str = "climaguard-evidence"
    S3_BUCKET_GEOSPATIAL: str = "climaguard-geospatial"

    # Rate limiting
    RATE_LIMIT_DEFAULT: str = "100/minute"
    RATE_LIMIT_AUTH: str = "10/minute"
    RATE_LIMIT_INCIDENT_SUBMIT: str = "5/minute"

    # LLM
    LLM_PROVIDER: str = "openai"
    LLM_API_KEY: str = ""
    LLM_MODEL: str = "gpt-4o"
    LLM_MAX_TOKENS: int = 1024

    # Telegram Bot — token is NEVER logged or returned in API responses
    TELEGRAM_BOT_TOKEN: str = ""
    TELEGRAM_WEBHOOK_SECRET: str = ""   # REQUIRED in production; optional in development
    # Delivery mode:
    #   auto    — development: long polling when no webhook is registered with Telegram;
    #             production: webhook only (never polls)
    #   polling — always long-poll (refuses to start if Telegram has an active webhook)
    #   webhook — webhook only; the poller never starts
    TELEGRAM_MODE: str = "auto"
    TELEGRAM_POLL_TIMEOUT_SECONDS: int = 30        # getUpdates long-poll duration
    TELEGRAM_OFFSET_FILE: str = ".telegram_offset.json"   # persisted update offset
    # Updates whose message is older than this are acknowledged but not answered
    # (e.g. messages that queued up while the backend was off). 0 disables the check.
    TELEGRAM_STALE_UPDATE_SECONDS: int = 300

    # Google Gemini — AI assistant (web + Telegram bot)
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.0-flash-lite"

    # Default city
    DEFAULT_CITY_LAT: float = 19.0760
    DEFAULT_CITY_LNG: float = 72.8777
    DEFAULT_CITY_NAME: str = "Mumbai"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
