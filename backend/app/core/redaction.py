"""
Secret redaction for logs and error messages.

The Telegram Bot API puts the bot token in the URL path
(https://api.telegram.org/bot<TOKEN>/method). httpx exceptions and request logs
include that URL, so any `f"... {e}"` could leak the token. Everything that
might contain a Telegram URL or exception text must pass through `redact()`,
and `install_log_redaction()` adds a safety net on every log handler.
"""
from __future__ import annotations

import logging
import re

# bot<digits>:<35-ish url-safe chars>  — Telegram token format
_TOKEN_PATTERN = re.compile(r"bot\d{5,}:[A-Za-z0-9_-]{20,}")
# Any Telegram Bot API URL (they embed the token and are never useful in logs)
_TELEGRAM_URL_PATTERN = re.compile(r"https?://api\.telegram\.org/\S*", re.IGNORECASE)
TELEGRAM_URL_PLACEHOLDER = "<telegram-api-url>"
# A bare token not prefixed with "bot"
_BARE_TOKEN_PATTERN = re.compile(r"\b\d{5,}:[A-Za-z0-9_-]{30,}\b")
# API keys passed as URL query parameters (e.g. Gemini ?key=...)
_QUERY_KEY_PATTERN = re.compile(r"([?&](?:key|api_key|apikey|token|access_token)=)[^&\s'\"]+", re.IGNORECASE)

REDACTED = "<REDACTED>"


def _configured_secrets() -> list[str]:
    try:
        from app.core.config import settings
    except Exception:  # pragma: no cover - config import failure
        return []
    secrets = []
    for name in ("TELEGRAM_BOT_TOKEN", "TELEGRAM_WEBHOOK_SECRET", "GEMINI_API_KEY",
                 "LLM_API_KEY", "IMD_API_KEY", "NASA_EARTHDATA_PASSWORD",
                 "JWT_SECRET_KEY", "APP_SECRET_KEY"):
        value = getattr(settings, name, None)
        if value and isinstance(value, str) and len(value) >= 8:
            secrets.append(value)
    return secrets


def redact(value: object) -> str:
    """Return `str(value)` with bot tokens and configured secrets removed."""
    text = str(value)
    for secret in _configured_secrets():
        text = text.replace(secret, REDACTED)
    text = _TELEGRAM_URL_PATTERN.sub(TELEGRAM_URL_PLACEHOLDER, text)
    text = _TOKEN_PATTERN.sub(f"bot{REDACTED}", text)
    text = _BARE_TOKEN_PATTERN.sub(REDACTED, text)
    text = _QUERY_KEY_PATTERN.sub(rf"\1{REDACTED}", text)
    return text


class RedactingFilter(logging.Filter):
    """Scrubs secrets from every log record (message, args and exception text).

    Argument structure is preserved (tuple stays a tuple, dict stays a dict),
    because some formatters — e.g. uvicorn's access log — read record.args directly.
    """

    @staticmethod
    def _clean(value: object) -> object:
        return redact(value) if isinstance(value, str) else value

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            if isinstance(record.msg, str):
                record.msg = redact(record.msg)
            elif record.msg is not None and not isinstance(record.msg, (int, float)):
                record.msg = redact(record.msg)
            if isinstance(record.args, tuple):
                record.args = tuple(self._clean(a) if isinstance(a, str) else
                                    (redact(a) if isinstance(a, BaseException) else a)
                                    for a in record.args)
            elif isinstance(record.args, dict):
                record.args = {k: self._clean(v) for k, v in record.args.items()}
            if record.exc_info and not record.exc_text:
                # Formatter.format() uses a pre-set exc_text instead of re-rendering
                # the traceback, so the unredacted original is never written out.
                record.exc_text = redact(logging.Formatter().formatException(record.exc_info))
        except Exception:
            # Never let redaction break logging itself.
            pass
        return True


def install_log_redaction() -> None:
    """Attach the redacting filter to root and uvicorn handlers (idempotent)."""
    for name in (None, "uvicorn", "uvicorn.error", "uvicorn.access"):
        for handler in logging.getLogger(name).handlers:
            if not any(isinstance(f, RedactingFilter) for f in handler.filters):
                handler.addFilter(RedactingFilter())
