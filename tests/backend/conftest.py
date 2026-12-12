"""
Pytest configuration for CLIMAGUARD backend tests.
Uses SQLite in-memory database — no PostgreSQL required for unit tests.
"""
import os
import pytest

# Override DATABASE_URL to use SQLite for all tests
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./test_climaguard.db")
os.environ.setdefault("DATABASE_SYNC_URL", "sqlite:///./test_climaguard.db")
os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("APP_DEBUG", "false")
os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-not-for-production")
