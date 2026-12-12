"""
CLIMAGUARD Telegram delivery manager: long polling for local development.

Telegram delivers messages to a bot in exactly one of two ways:
  * webhook  — Telegram POSTs updates to a public HTTPS URL (production)
  * polling  — we call getUpdates (local development; no public URL needed)
Telegram itself refuses getUpdates while a webhook is registered (HTTP 409),
and this module additionally guarantees the two never run at once in-process.

Mode resolution (settings.TELEGRAM_MODE):
  auto     development: poll if Telegram has NO webhook, otherwise defer to it
           production / test: webhook only, never polls
  polling  always poll; refuses to start (and reports the conflict) if Telegram
           has an active webhook. It never deletes a webhook on its own.
  webhook  never poll

Message handling is NOT implemented here: the existing handler used by the
webhook route is injected via configure(), so polling and webhook delivery
produce identical replies (commands, English/Hindi/Assamese, location, ...).

Delivery guarantees:
  * The offset is persisted after every update, so a restart never re-fetches
    updates that were already handled.
  * Each update_id is processed at most once per process (shared by polling
    and webhook). A handler crash is logged and the update is still
    acknowledged, so one poisonous message cannot wedge the bot.

Security: the bot token only appears inside request URLs built in _call();
that URL is never logged, and every error string goes through redact().
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import random
import tempfile
import time
from collections import OrderedDict
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable, Optional

import httpx

from app.core.config import settings
from app.core.redaction import redact

logger = logging.getLogger("climaguard.telegram.poller")

Handler = Callable[[dict], Awaitable[None]]
ClientFactory = Callable[[], httpx.AsyncClient]

ALLOWED_UPDATES = ["message", "edited_message"]
_API_BASE = "https://api.telegram.org"

BACKOFF_BASE_SECONDS = 1.0
BACKOFF_MAX_SECONDS = 60.0
MAX_CONSECUTIVE_409 = 3          # 409 without a webhook => another process is polling
SEEN_CACHE_SIZE = 2000


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def compute_backoff(attempt: int, rand: Callable[[], float] = random.random) -> float:
    """Exponential backoff (1s, 2s, 4s ... capped at 60s) with 50-100% jitter."""
    raw = min(BACKOFF_MAX_SECONDS, BACKOFF_BASE_SECONDS * (2 ** max(0, attempt)))
    return raw * (0.5 + rand() / 2)


class TelegramApiError(Exception):
    """Telegram answered with ok=false (or a non-JSON error). Never contains the URL."""

    def __init__(self, method: str, status: int, description: str,
                 retry_after: Optional[int] = None):
        super().__init__(f"{method} failed (HTTP {status}): {description}")
        self.method = method
        self.status = status
        self.description = description
        self.retry_after = retry_after


class OffsetStore:
    """Persists the last handled update_id (atomic write; tolerant of corruption)."""

    def __init__(self, path: str, bot_id: Optional[int]):
        self.path = path
        self.bot_id = bot_id

    def load(self) -> Optional[int]:
        try:
            with open(self.path, "r", encoding="utf-8") as f:
                data = json.load(f)
            # An offset belongs to one bot; a different token starts fresh.
            if self.bot_id is not None and data.get("bot_id") not in (None, self.bot_id):
                return None
            value = data.get("last_update_id")
            return value if isinstance(value, int) and value >= 0 else None
        except FileNotFoundError:
            return None
        except (OSError, ValueError, AttributeError):
            logger.warning("Telegram offset file unreadable; starting without a saved offset.")
            return None

    def save(self, last_update_id: int) -> None:
        directory = os.path.dirname(os.path.abspath(self.path))
        try:
            fd, tmp = tempfile.mkstemp(dir=directory, prefix=".tg_offset_", suffix=".tmp")
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump({"bot_id": self.bot_id, "last_update_id": last_update_id,
                           "saved_at": _now_iso()}, f)
            os.replace(tmp, self.path)
        except OSError as e:
            logger.warning(f"Could not persist Telegram offset: {redact(e)}")


def ignore_reason(update: dict, bot_id: Optional[int]) -> Optional[str]:
    """Return why an update must not be answered, or None if it is supported."""
    message = update.get("message") or update.get("edited_message")
    if not isinstance(message, dict):
        return "unsupported update type"
    chat = message.get("chat")
    if not isinstance(chat, dict) or "id" not in chat:
        return "malformed message"
    sender = message.get("from") or {}
    if sender.get("is_bot") or (bot_id is not None and sender.get("id") == bot_id):
        return "message from a bot"
    if not (message.get("text") or message.get("location")):
        return "unsupported message content"
    return None


class TelegramDelivery:
    """Owns the delivery mode, the polling task, dedupe state and status reporting."""

    def __init__(self, client_factory: Optional[ClientFactory] = None,
                 sleep: Callable[[float], Awaitable[Any]] = asyncio.sleep):
        self._client_factory = client_factory or (lambda: httpx.AsyncClient())
        self._sleep = sleep
        self._handler: Optional[Handler] = None
        self._task: Optional[asyncio.Task] = None
        self._client: Optional[httpx.AsyncClient] = None
        self._seen: "OrderedDict[int, None]" = OrderedDict()
        self.reset_state()

    # ── state ────────────────────────────────────────────────────────────────

    def reset_state(self) -> None:
        self.state = "stopped"       # stopped|starting|polling|webhook|conflict|error|disabled
        self.polling_running = False
        self.active_mode = "none"    # polling | webhook | none
        self.webhook_configured: Optional[bool] = None
        self.conflict: Optional[str] = None
        self.last_error: Optional[str] = None
        self.last_error_at: Optional[str] = None
        self.last_successful_poll: Optional[str] = None
        self.last_successful_update: Optional[str] = None
        self.updates_received = 0
        self.updates_processed = 0
        self.duplicates_skipped = 0
        self.updates_ignored = 0
        self.offset: Optional[int] = None
        self.last_update_id: Optional[int] = None
        self.bot_id: Optional[int] = None
        self.bot_username: Optional[str] = None
        self.consecutive_failures = 0

    def configure(self, handler: Handler) -> None:
        """Inject the existing update handler (the one the webhook route uses)."""
        self._handler = handler

    def _record_error(self, message: str) -> None:
        self.last_error = redact(message)[:300]
        self.last_error_at = _now_iso()

    def status(self) -> dict:
        """Snapshot for the admin status endpoint. Contains no secrets."""
        return {
            "mode_configured": settings.telegram_mode,
            "active_mode": self.active_mode,
            "delivery_state": self.state,
            "polling_running": self.polling_running,
            "polling_offset": self.offset,
            "conflict": self.conflict,
            "last_successful_poll": self.last_successful_poll,
            "last_successful_update": self.last_successful_update,
            "last_error": redact(self.last_error) if self.last_error else None,
            "last_error_at": self.last_error_at,
            "updates_received": self.updates_received,
            "updates_processed": self.updates_processed,
            "duplicates_skipped": self.duplicates_skipped,
            "updates_ignored": self.updates_ignored,
        }

    # ── mutual exclusion with the webhook route ──────────────────────────────

    def webhook_delivery_allowed(self) -> bool:
        """The webhook endpoint must refuse updates while polling owns delivery."""
        return not self.polling_running and settings.telegram_mode != "polling"

    # ── Telegram API ─────────────────────────────────────────────────────────

    async def _call(self, method: str, payload: Optional[dict] = None,
                    timeout: float = 15.0) -> Any:
        assert self._client is not None, "client not open"
        url = f"{_API_BASE}/bot{settings.TELEGRAM_BOT_TOKEN}/{method}"   # never logged
        resp = await self._client.post(url, json=payload or {}, timeout=timeout)
        try:
            data = resp.json()
        except ValueError:
            raise TelegramApiError(method, resp.status_code, "non-JSON response from Telegram")
        if not isinstance(data, dict) or not data.get("ok"):
            data = data if isinstance(data, dict) else {}
            retry_after = (data.get("parameters") or {}).get("retry_after")
            raise TelegramApiError(
                method, int(data.get("error_code") or resp.status_code),
                redact(data.get("description") or "unknown error"),
                retry_after if isinstance(retry_after, int) else None,
            )
        return data.get("result")

    async def _webhook_url(self) -> str:
        info = await self._call("getWebhookInfo") or {}
        return info.get("url") or ""

    # ── lifecycle ────────────────────────────────────────────────────────────

    def start(self) -> None:
        """Begin delivery in the background. Never blocks startup and never raises."""
        if self._task and not self._task.done():
            return
        self.reset_state_for_start()
        self._task = asyncio.get_running_loop().create_task(self._run(), name="telegram-delivery")

    def reset_state_for_start(self) -> None:
        # Keep counters across restarts; reset the transient delivery state.
        self.state = "starting"
        self.polling_running = False
        self.conflict = None

    async def stop(self, timeout: float = 10.0) -> None:
        """Cancel the background task and wait for it to finish."""
        task = self._task
        if task and not task.done():
            task.cancel()
            await asyncio.wait({task}, timeout=timeout)
        self._task = None
        self.polling_running = False
        if self.state in ("polling", "starting"):
            self.state = "stopped"
        if self.active_mode == "polling":
            self.active_mode = "none"

    def note_webhook_registered(self) -> None:
        """Called after a successful setWebhook: webhook now owns delivery."""
        self.webhook_configured = True
        self.active_mode = "webhook"
        self.state = "webhook"
        self.conflict = None

    @property
    def task_done(self) -> bool:
        return self._task is None or self._task.done()

    # ── main task ────────────────────────────────────────────────────────────

    async def _run(self) -> None:
        try:
            async with self._client_factory() as client:
                self._client = client
                if not await self._decide():
                    return
                await self._poll_loop()
        except asyncio.CancelledError:
            raise
        except Exception as e:  # last resort: never let this task die silently
            self.state = "error"
            self._record_error(f"Telegram delivery crashed: {type(e).__name__}: {redact(e)}")
            logger.error(self.last_error)
        finally:
            self.polling_running = False
            self._client = None
            if self.state in ("polling", "starting"):
                self.state = "stopped"
            if self.active_mode == "polling":
                self.active_mode = "none"

    async def _decide(self) -> bool:
        """Resolve the mode. Returns True when polling should start."""
        mode = settings.telegram_mode

        if not settings.TELEGRAM_BOT_TOKEN:
            self.state = "disabled"
            self._record_error("TELEGRAM_BOT_TOKEN is not configured.")
            logger.warning("Telegram delivery disabled: bot token not configured.")
            return False

        # Webhook-only situations need no network call here.
        auto_polls = mode == "auto" and settings.is_development
        if mode == "webhook" or (mode == "auto" and not auto_polls):
            self.active_mode = "webhook"
            self.state = "webhook"
            logger.info(f"Telegram delivery: webhook only (TELEGRAM_MODE={mode}, "
                        f"APP_ENV={settings.APP_ENV}). Polling will not start.")
            return False

        attempt = 0
        while True:   # getMe + getWebhookInfo, retried with backoff until it works
            try:
                me = await self._call("getMe") or {}
                self.bot_id = me.get("id")
                self.bot_username = me.get("username")
                webhook_url = await self._webhook_url()
                break
            except asyncio.CancelledError:
                raise
            except TelegramApiError as e:
                if e.status in (401, 404):
                    return self._fatal("Telegram rejected the bot token.")
                self._record_error(str(e))
            except httpx.HTTPError as e:
                self._record_error(f"Cannot reach Telegram: {type(e).__name__}")
            delay = compute_backoff(attempt)
            attempt += 1
            logger.warning(f"Telegram startup check failed; retrying in {delay:.0f}s "
                           f"({self.last_error})")
            await self._sleep(delay)

        self.webhook_configured = bool(webhook_url)
        if webhook_url:
            host = httpx.URL(webhook_url).host or "unknown host"
            self.state = "conflict"
            self.active_mode = "webhook"
            if mode == "polling":
                self.conflict = (f"TELEGRAM_MODE=polling but Telegram has an active webhook ({host}). "
                                 "Polling was NOT started. Remove the webhook, or set TELEGRAM_MODE=webhook.")
            else:
                self.conflict = (f"Telegram has an active webhook ({host}); polling was not started "
                                 "(TELEGRAM_MODE=auto defers to the webhook).")
            logger.warning(self.conflict)
            return False

        logger.info(f"Telegram: no webhook registered; starting long polling as @{self.bot_username}.")
        return True

    def _fatal(self, message: str) -> bool:
        self.state = "error"
        self._record_error(message)
        logger.error(message)
        return False

    async def _poll_loop(self) -> None:
        store = OffsetStore(settings.TELEGRAM_OFFSET_FILE, self.bot_id)
        self.last_update_id = store.load()
        self.offset = self.last_update_id + 1 if self.last_update_id is not None else None
        self.state, self.active_mode, self.polling_running = "polling", "polling", True

        failures = 0
        conflicts = 0
        while True:
            payload: dict = {"timeout": settings.TELEGRAM_POLL_TIMEOUT_SECONDS,
                             "allowed_updates": ALLOWED_UPDATES}
            if self.offset is not None:
                payload["offset"] = self.offset
            try:
                updates = await self._call("getUpdates", payload,
                                           timeout=settings.TELEGRAM_POLL_TIMEOUT_SECONDS + 15)
                failures = conflicts = 0
                self.consecutive_failures = 0
                self.last_successful_poll = _now_iso()
            except asyncio.CancelledError:
                raise
            except TelegramApiError as e:
                if e.status == 409:
                    conflicts += 1
                    if await self._is_conflict_fatal(conflicts):
                        return
                    delay = compute_backoff(conflicts)
                elif e.status in (401, 404):
                    self._fatal("Telegram rejected the bot token; polling stopped.")
                    return
                elif e.status == 429:
                    delay = float((e.retry_after or 5) + 1)
                    self._record_error(f"Telegram rate limit hit; waiting {delay:.0f}s")
                else:
                    delay = self._note_failure(str(e), failures)
                    failures += 1
                await self._sleep(delay)
                continue
            except (httpx.HTTPError, ValueError) as e:
                delay = self._note_failure(f"Network error talking to Telegram: {type(e).__name__}", failures)
                failures += 1
                await self._sleep(delay)
                continue

            for update in updates or []:
                await self._handle_polled(update, store)

    def _note_failure(self, message: str, failures: int) -> float:
        self.consecutive_failures = failures + 1
        self._record_error(message)
        delay = compute_backoff(failures)
        logger.warning(f"{self.last_error}; retrying in {delay:.0f}s")
        return delay

    async def _is_conflict_fatal(self, consecutive: int) -> bool:
        """409 from getUpdates: webhook registered (fatal) or another poller (retry, then fatal)."""
        try:
            webhook_url = await self._webhook_url()
        except asyncio.CancelledError:
            raise
        except Exception:
            webhook_url = ""
        if webhook_url:
            self.webhook_configured = True
            self.conflict = ("A webhook was registered with Telegram while polling; "
                             "polling stopped so the two cannot run together.")
            self.state, self.active_mode = "conflict", "webhook"
            logger.warning(self.conflict)
            return True
        if consecutive >= MAX_CONSECUTIVE_409:
            self.conflict = ("Another process is calling getUpdates for this bot (HTTP 409). "
                             "Stop the other backend instance, then restart this one.")
            self.state = "conflict"
            self._record_error(self.conflict)
            logger.warning(self.conflict)
            return True
        self._record_error("HTTP 409 from getUpdates; another poller may be active, retrying")
        return False

    async def _handle_polled(self, update: dict, store: OffsetStore) -> None:
        uid = update.get("update_id")
        if not isinstance(uid, int):
            self.updates_ignored += 1
            return
        self.updates_received += 1
        if self.last_update_id is not None and uid <= self.last_update_id:
            self.duplicates_skipped += 1   # re-delivered after we already handled it
        else:
            await self.process_update(update, source="polling")
        # Acknowledge: advance and persist the offset whether handled, ignored or failed.
        self.last_update_id = max(uid, self.last_update_id or uid)
        self.offset = self.last_update_id + 1
        store.save(self.last_update_id)

    # ── update pipeline (shared by polling and webhook) ──────────────────────

    async def process_update(self, update: dict, source: str = "webhook") -> str:
        """Dedupe, filter and hand one update to the existing handler.

        Returns: processed | duplicate | ignored | error
        """
        uid = update.get("update_id") if isinstance(update, dict) else None
        if not isinstance(uid, int):
            self.updates_ignored += 1
            return "ignored"
        if uid in self._seen:
            self.duplicates_skipped += 1
            return "duplicate"
        self._seen[uid] = None            # mark before handling: concurrent retries are skipped
        while len(self._seen) > SEEN_CACHE_SIZE:
            self._seen.popitem(last=False)
        if source == "webhook":
            self.updates_received += 1

        reason = ignore_reason(update, self.bot_id)
        if reason is None and source == "polling" and settings.TELEGRAM_STALE_UPDATE_SECONDS > 0:
            message = update.get("message") or update.get("edited_message")
            sent_at = message.get("date")
            if isinstance(sent_at, (int, float)) and time.time() - sent_at > settings.TELEGRAM_STALE_UPDATE_SECONDS:
                reason = "stale (queued while the bot was offline)"
        if reason:
            self.updates_ignored += 1
            logger.info(f"Ignoring Telegram update {uid}: {reason}")
            return "ignored"

        if self._handler is None:
            self._record_error("No Telegram update handler configured.")
            return "error"
        try:
            await self._handler(update)
        except asyncio.CancelledError:
            raise
        except Exception as e:
            self._record_error(f"Handler failed for update {uid}: {type(e).__name__}: {redact(e)}")
            logger.error(self.last_error)
            return "error"
        self.updates_processed += 1
        self.last_successful_update = _now_iso()
        return "processed"


# Process-wide instance used by the app (tests create their own).
telegram_delivery = TelegramDelivery()
