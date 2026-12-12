"""CORS configuration for the deployed Vercel frontend -> Render backend setup."""
import os
import sys

import httpx
import pytest
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../../backend"))

from app.core.config import Settings, settings

VERCEL = "https://climaguard-theta.vercel.app"


def test_default_origins_include_local_dev_and_vercel():
    default = Settings.model_fields["CORS_ORIGINS"].default
    origins = [o.strip() for o in default.split(",")]
    assert VERCEL in origins
    assert "http://localhost:5173" in origins


def test_origin_parsing_tolerates_slashes_spaces_and_empties(monkeypatch):
    monkeypatch.setattr(settings, "CORS_ORIGINS", f" {VERCEL}/ ,, http://localhost:5173 , ")
    assert settings.cors_origins_list == [VERCEL, "http://localhost:5173"]


def _app(monkeypatch, origins: str) -> FastAPI:
    # Same middleware arguments as app/main.py
    monkeypatch.setattr(settings, "CORS_ORIGINS", origins)
    app = FastAPI()
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins_list,
                       allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

    @app.post("/api/v1/auth/login")
    async def login():
        return {"ok": True}
    return app


async def _preflight(app, origin):
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        return await c.options("/api/v1/auth/login", headers={
            "Origin": origin, "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,authorization"})


async def test_preflight_from_vercel_origin_is_allowed_with_auth_header(monkeypatch):
    app = _app(monkeypatch, Settings.model_fields["CORS_ORIGINS"].default)
    r = await _preflight(app, VERCEL)
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == VERCEL
    assert r.headers["access-control-allow-credentials"] == "true"
    assert "authorization" in r.headers["access-control-allow-headers"].lower()


async def test_preflight_from_unlisted_origin_is_rejected(monkeypatch):
    app = _app(monkeypatch, Settings.model_fields["CORS_ORIGINS"].default)
    r = await _preflight(app, "https://evil.example.com")
    assert r.status_code == 400
    assert "access-control-allow-origin" not in r.headers


async def test_trailing_slash_in_env_value_still_matches(monkeypatch):
    app = _app(monkeypatch, f"{VERCEL}/")        # the classic misconfiguration
    r = await _preflight(app, VERCEL)
    assert r.status_code == 200 and r.headers["access-control-allow-origin"] == VERCEL
