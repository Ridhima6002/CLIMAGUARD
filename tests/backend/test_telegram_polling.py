"""
Tests for Telegram long polling, delivery-mode exclusivity, and bot commands.

EVERYTHING here runs against an in-process fake of the Telegram Bot API
(httpx.MockTransport). Nothing contacts the real Telegram network, so these
tests prove our logic only. They do NOT prove real delivery to @climovaBot,
which can only be confirmed by sending /start from a real Telegram account.
"""
import asyncio
import json
import logging
import os
import sys
import time
from unittest.mock import AsyncMock

import httpx
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../../backend"))

from app.core.config import settings
from app.services import telegram_poller as tp
from app.services.telegram_poller import TelegramDelivery, ignore_reason, compute_backoff, OffsetStore
from app.api.v1.routes import telegram as tg_routes

# A fake token in the real format. The tests assert this never leaks.
FAKE_SECRET_PART = "AAFakeTokenSecretPart_0123456789abcdefghij"
FAKE_TOKEN = f"1234567890:{FAKE_SECRET_PART}"
BOT_ID = 1234567890
REAL_ASYNC_CLIENT = httpx.AsyncClient


# ── Fake Telegram Bot API ─────────────────────────────────────────────────────

class FakeTelegram:
    def __init__(self, webhook_url: str = "", updates=None, honor_offset: bool = True):
        self.webhook_url = webhook_url
        self.updates = list(updates or [])
        self.honor_offset = honor_offset
        self.calls: list[tuple[str, dict]] = []
        self.script: dict[str, list] = {}     # method -> queued responses / exceptions
        self.sent: list[dict] = []            # sendMessage payloads
        self.hold_get_updates = False
        self.get_updates_cancelled = False
        self.weather_status = 200

    def methods(self) -> list[str]:
        return [m for m, _ in self.calls]

    def payloads(self, method: str) -> list[dict]:
        return [p for m, p in self.calls if m == method]

    @staticmethod
    def ok(result):
        return httpx.Response(200, json={"ok": True, "result": result})

    @staticmethod
    def err(status: int, description: str, retry_after: int | None = None):
        body = {"ok": False, "error_code": status, "description": description}
        if retry_after is not None:
            body["parameters"] = {"retry_after": retry_after}
        return httpx.Response(status, json=body)

    async def __call__(self, request: httpx.Request) -> httpx.Response:
        host = request.url.host
        if host == "api.telegram.org":
            return await self._telegram(request)
        if host.endswith("open-meteo.com") and "geocoding" in host:
            return httpx.Response(200, json={"results": [{"latitude": 18.52, "longitude": 73.86}]})
        if host.endswith("open-meteo.com"):
            if self.weather_status != 200:
                return httpx.Response(self.weather_status, json={})
            return httpx.Response(200, json={"current": {
                "time": "2026-12-13T10:00", "temperature_2m": 31.5, "apparent_temperature": 36.0,
                "relative_humidity_2m": 78, "wind_speed_10m": 12.0, "precipitation": 4.2,
                "weather_code": 63, "surface_pressure": 1008.0, "visibility": 8000},
                "daily": {"sunrise": ["2026-12-13T06:50"], "sunset": ["2026-12-13T18:00"]}})
        if "nominatim" in host:
            return httpx.Response(200, json={"address": {"city": "Pune"}})
        return httpx.Response(404, json={})

    async def _telegram(self, request: httpx.Request) -> httpx.Response:
        method = request.url.path.rsplit("/", 1)[-1]
        payload = json.loads(request.content) if request.content else {}
        self.calls.append((method, payload))

        queue = self.script.get(method)
        if queue:
            item = queue.pop(0)
            if isinstance(item, Exception):
                raise item
            return item

        if method == "getMe":
            return self.ok({"id": BOT_ID, "is_bot": True, "first_name": "Test", "username": "climovaBot"})
        if method == "getWebhookInfo":
            return self.ok({"url": self.webhook_url, "pending_update_count": 0})
        if method == "sendMessage":
            self.sent.append(payload)
            return self.ok({"message_id": len(self.sent)})
        if method == "getUpdates":
            if self.hold_get_updates:
                try:
                    await asyncio.sleep(3600)
                except asyncio.CancelledError:
                    self.get_updates_cancelled = True
                    raise
            offset = payload.get("offset")
            if self.honor_offset and offset is not None:
                self.updates = [u for u in self.updates if u["update_id"] >= offset]
            batch, self.updates = (list(self.updates), []) if self.updates else ([], [])
            if not batch:
                await asyncio.sleep(0.01)    # emulate an empty long poll without spinning
            return self.ok(batch)
        return self.err(404, "Not Found")


def msg(update_id, text="/start", user_id=111, chat_id=111, date=None, **extra):
    message = {"message_id": update_id, "date": int(date if date is not None else time.time()),
               "chat": {"id": chat_id, "type": "private"},
               "from": {"id": user_id, "is_bot": False, "first_name": "T"}}
    if text is not None:
        message["text"] = text
    message.update(extra)
    return {"update_id": update_id, "message": message}


# ── fixtures / helpers ────────────────────────────────────────────────────────

@pytest.fixture(autouse=True)
def telegram_settings(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "TELEGRAM_BOT_TOKEN", FAKE_TOKEN)
    monkeypatch.setattr(settings, "TELEGRAM_MODE", "auto")
    monkeypatch.setattr(settings, "APP_ENV", "development")
    monkeypatch.setattr(settings, "TELEGRAM_WEBHOOK_SECRET", "")
    monkeypatch.setattr(settings, "TELEGRAM_POLL_TIMEOUT_SECONDS", 1)
    monkeypatch.setattr(settings, "TELEGRAM_STALE_UPDATE_SECONDS", 300)
    monkeypatch.setattr(settings, "TELEGRAM_OFFSET_FILE", str(tmp_path / "offset.json"))


class Delays(list):
    async def sleep(self, seconds):
        self.append(seconds)
        await asyncio.sleep(0)


def make_delivery(fake: FakeTelegram, handler=None, delays: Delays | None = None):
    delays = delays if delays is not None else Delays()
    d = TelegramDelivery(
        client_factory=lambda: REAL_ASYNC_CLIENT(transport=httpx.MockTransport(fake)),
        sleep=delays.sleep,
    )
    d.configure(handler or AsyncMock())
    d.delays = delays
    return d


async def wait_for(predicate, timeout=3.0):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return
        await asyncio.sleep(0.01)
    raise AssertionError("condition not reached in time")


@pytest.fixture
def mock_network(monkeypatch):
    """Route ALL httpx.AsyncClient traffic (Telegram, Open-Meteo, Nominatim) to a FakeTelegram."""
    def install(fake: FakeTelegram):
        class Patched(REAL_ASYNC_CLIENT):
            def __init__(self, *a, **kw):
                kw["transport"] = httpx.MockTransport(fake)
                super().__init__(*a, **kw)
        monkeypatch.setattr(httpx, "AsyncClient", Patched)
        return fake
    return install


# ── 1. polling starts / does not start ────────────────────────────────────────

async def test_polling_starts_when_no_webhook():
    fake = FakeTelegram(webhook_url="")
    d = make_delivery(fake)
    d.start()
    await wait_for(lambda: d.polling_running)
    assert d.state == "polling" and d.active_mode == "polling"
    await wait_for(lambda: "getUpdates" in fake.methods())
    assert fake.methods()[:2] == ["getMe", "getWebhookInfo"]      # checked for a webhook first
    assert d.bot_id == BOT_ID
    await d.stop()


async def test_polling_does_not_start_when_webhook_exists():
    fake = FakeTelegram(webhook_url="https://bot.example.com/api/v1/telegram/webhook")
    d = make_delivery(fake)
    d.start()
    await wait_for(lambda: d.state == "conflict")
    assert d.polling_running is False
    assert "getUpdates" not in fake.methods()                      # never polled
    assert "bot.example.com" in d.conflict and "/api/v1" not in d.conflict   # host only, not full URL
    assert d.webhook_configured is True and d.active_mode == "webhook"
    await d.stop()


async def test_explicit_polling_mode_reports_conflict_with_webhook(monkeypatch):
    monkeypatch.setattr(settings, "TELEGRAM_MODE", "polling")
    fake = FakeTelegram(webhook_url="https://bot.example.com/hook")
    d = make_delivery(fake)
    d.start()
    await wait_for(lambda: d.state == "conflict")
    assert "NOT started" in d.conflict and "getUpdates" not in fake.methods()
    assert "deleteWebhook" not in fake.methods()                   # never removes a webhook itself
    await d.stop()


@pytest.mark.parametrize("mode,env", [
    ("webhook", "development"),      # explicit webhook mode
    ("auto", "production"),          # auto never polls in production
    ("auto", "test"),                # ...nor under pytest
])
async def test_polling_never_starts_in_webhook_only_configurations(monkeypatch, mode, env):
    monkeypatch.setattr(settings, "TELEGRAM_MODE", mode)
    monkeypatch.setattr(settings, "APP_ENV", env)
    fake = FakeTelegram()
    d = make_delivery(fake)
    d.start()
    await wait_for(lambda: d.state == "webhook")
    assert d.polling_running is False and d.active_mode == "webhook"
    assert fake.calls == []                                        # no network at all
    await d.stop()


async def test_disabled_without_token(monkeypatch):
    monkeypatch.setattr(settings, "TELEGRAM_BOT_TOKEN", "")
    fake = FakeTelegram()
    d = make_delivery(fake)
    d.start()
    await wait_for(lambda: d.state == "disabled")
    assert fake.calls == [] and "not configured" in d.last_error


# ── 2. duplicates ─────────────────────────────────────────────────────────────

async def test_duplicate_updates_are_processed_once():
    handled = []

    async def handler(update):
        handled.append(update["update_id"])

    fake = FakeTelegram(updates=[msg(1), msg(1), msg(2)])          # 1 delivered twice
    d = make_delivery(fake, handler)
    d.start()
    await wait_for(lambda: d.updates_processed == 2)
    await d.stop()
    assert handled == [1, 2]
    assert d.duplicates_skipped == 1


async def test_offset_persists_across_restart_and_blocks_redelivery():
    handled = []

    async def handler(update):
        handled.append(update["update_id"])

    # run 1
    fake1 = FakeTelegram(updates=[msg(10), msg(11)])
    d1 = make_delivery(fake1, handler)
    d1.start()
    await wait_for(lambda: d1.updates_processed == 2)
    await d1.stop()
    assert OffsetStore(settings.TELEGRAM_OFFSET_FILE, BOT_ID).load() == 11

    # run 2: new process, same offset file. First request must ask for offset 12.
    fake2 = FakeTelegram(updates=[], honor_offset=True)
    d2 = make_delivery(fake2, handler)
    d2.start()
    await wait_for(lambda: "getUpdates" in fake2.methods())
    assert fake2.payloads("getUpdates")[0]["offset"] == 12
    await d2.stop()

    # run 3: Telegram misbehaves and re-sends already handled ids -> still not reprocessed
    fake3 = FakeTelegram(updates=[msg(10), msg(11), msg(12)], honor_offset=False)
    d3 = make_delivery(fake3, handler)
    d3.start()
    await wait_for(lambda: d3.updates_processed == 1)
    await d3.stop()
    assert handled == [10, 11, 12]
    assert d3.duplicates_skipped == 2


async def test_offset_file_for_a_different_bot_is_ignored(tmp_path):
    path = str(tmp_path / "o.json")
    OffsetStore(path, 999).save(500)
    assert OffsetStore(path, BOT_ID).load() is None


async def test_corrupt_offset_file_is_tolerated(tmp_path):
    path = tmp_path / "o.json"
    path.write_text("{not json")
    assert OffsetStore(str(path), BOT_ID).load() is None


# ── 3. shutdown ───────────────────────────────────────────────────────────────

async def test_shutdown_cancels_polling_task_even_mid_request():
    fake = FakeTelegram()
    fake.hold_get_updates = True                                   # getUpdates blocks (long poll)
    d = make_delivery(fake)
    d.start()
    await wait_for(lambda: "getUpdates" in fake.methods())
    task = d._task
    started = time.monotonic()
    await d.stop()
    assert time.monotonic() - started < 2
    assert task.done() and d.task_done
    assert fake.get_updates_cancelled is True                      # in-flight request was cancelled
    assert d.polling_running is False and d.state == "stopped" and d.active_mode == "none"


async def test_stop_is_safe_when_never_started():
    d = make_delivery(FakeTelegram())
    await d.stop()
    assert d.polling_running is False


# ── 4. webhook vs polling can't run together ──────────────────────────────────

async def test_webhook_registered_while_polling_stops_polling():
    fake = FakeTelegram()
    d = make_delivery(fake)
    d.start()
    await wait_for(lambda: d.polling_running)
    # Someone registers a webhook: Telegram now answers getUpdates with 409
    fake.webhook_url = "https://bot.example.com/hook"
    fake.script["getUpdates"] = [FakeTelegram.err(409, "Conflict: can't use getUpdates method while webhook is active")]
    await wait_for(lambda: d.state == "conflict")
    assert d.polling_running is False and "webhook" in d.conflict.lower()
    await d.stop()


async def test_409_without_webhook_means_another_poller_and_stops_after_retries():
    fake = FakeTelegram()
    fake.script["getUpdates"] = [FakeTelegram.err(409, "Conflict: terminated by other getUpdates request")] * 5
    d = make_delivery(fake)
    d.start()
    await wait_for(lambda: d.state == "conflict")
    assert d.polling_running is False
    assert "another process" in d.conflict.lower()
    assert len(fake.payloads("getUpdates")) == tp.MAX_CONSECUTIVE_409
    await d.stop()


async def test_webhook_endpoint_refuses_while_polling(monkeypatch):
    from httpx import ASGITransport
    from app.main import app
    handler = AsyncMock()
    monkeypatch.setattr(tg_routes.telegram_delivery, "_handler", handler)
    monkeypatch.setattr(tg_routes.telegram_delivery, "polling_running", True)
    async with REAL_ASYNC_CLIENT(transport=ASGITransport(app=app), base_url="http://t") as c:
        r = await c.post("/api/v1/telegram/webhook", json=msg(1))
    assert r.status_code == 409
    handler.assert_not_called()


async def test_webhook_endpoint_accepts_when_not_polling(monkeypatch):
    from httpx import ASGITransport
    from app.main import app
    handler = AsyncMock()
    monkeypatch.setattr(tg_routes.telegram_delivery, "_handler", handler)
    monkeypatch.setattr(tg_routes.telegram_delivery, "polling_running", False)
    monkeypatch.setattr(tg_routes.telegram_delivery, "_seen", tp.OrderedDict())
    async with REAL_ASYNC_CLIENT(transport=ASGITransport(app=app), base_url="http://t") as c:
        r = await c.post("/api/v1/telegram/webhook", json=msg(7001))
        dup = await c.post("/api/v1/telegram/webhook", json=msg(7001))   # Telegram retry
    assert r.status_code == 200 and dup.status_code == 200
    assert handler.await_count == 1                                      # deduped


async def test_webhook_endpoint_refuses_in_polling_mode(monkeypatch):
    from httpx import ASGITransport
    from app.main import app
    monkeypatch.setattr(settings, "TELEGRAM_MODE", "polling")
    monkeypatch.setattr(tg_routes.telegram_delivery, "polling_running", False)
    async with REAL_ASYNC_CLIENT(transport=ASGITransport(app=app), base_url="http://t") as c:
        r = await c.post("/api/v1/telegram/webhook", json=msg(1))
    assert r.status_code == 409


# ── 5. production webhook secret ──────────────────────────────────────────────

@pytest.mark.parametrize("n,header,expected", [
    (1, None, 403), (2, "wrong-secret", 403), (3, "correct-secret-value", 200),
])
async def test_production_webhook_requires_valid_secret(monkeypatch, n, header, expected):
    from httpx import ASGITransport
    from app.main import app
    handler = AsyncMock()
    monkeypatch.setattr(settings, "APP_ENV", "production")
    monkeypatch.setattr(settings, "TELEGRAM_WEBHOOK_SECRET", "correct-secret-value")
    monkeypatch.setattr(tg_routes.telegram_delivery, "_handler", handler)
    monkeypatch.setattr(tg_routes.telegram_delivery, "polling_running", False)
    headers = {"X-Telegram-Bot-Api-Secret-Token": header} if header else {}
    async with REAL_ASYNC_CLIENT(transport=ASGITransport(app=app), base_url="http://t") as c:
        r = await c.post("/api/v1/telegram/webhook", json=msg(9000 + n), headers=headers)
    assert r.status_code == expected
    assert handler.await_count == (1 if expected == 200 else 0)      # forged requests never reach the handler


async def test_production_webhook_fails_closed_without_configured_secret(monkeypatch):
    from httpx import ASGITransport
    from app.main import app
    monkeypatch.setattr(settings, "APP_ENV", "production")
    monkeypatch.setattr(settings, "TELEGRAM_WEBHOOK_SECRET", "")
    handler = AsyncMock()
    monkeypatch.setattr(tg_routes.telegram_delivery, "_handler", handler)
    async with REAL_ASYNC_CLIENT(transport=ASGITransport(app=app), base_url="http://t") as c:
        r = await c.post("/api/v1/telegram/webhook", json=msg(1))
    assert r.status_code == 503
    handler.assert_not_called()


# ── 6. filtering: own messages and unsupported updates ────────────────────────

def test_ignore_reason_rules():
    assert ignore_reason(msg(1), BOT_ID) is None
    assert ignore_reason(msg(1, text=None, location={"latitude": 1.0, "longitude": 2.0}), BOT_ID) is None
    assert ignore_reason({"update_id": 2, "callback_query": {"id": "x"}}, BOT_ID) == "unsupported update type"
    assert ignore_reason({"update_id": 2, "channel_post": {"chat": {"id": 1}}}, BOT_ID) == "unsupported update type"
    bot_msg = msg(3)
    bot_msg["message"]["from"]["is_bot"] = True
    assert ignore_reason(bot_msg, BOT_ID) == "message from a bot"
    own = msg(4, user_id=BOT_ID)
    assert ignore_reason(own, BOT_ID) == "message from a bot"
    assert ignore_reason(msg(5, text=None, photo=[{"file_id": "x"}]), BOT_ID) == "unsupported message content"
    assert ignore_reason({"update_id": 6, "message": {"text": "hi"}}, BOT_ID) == "malformed message"


async def test_unsupported_and_own_updates_never_reach_handler():
    handler = AsyncMock()
    own = msg(21, user_id=BOT_ID)
    own["message"]["from"]["is_bot"] = True
    fake = FakeTelegram(updates=[
        {"update_id": 20, "callback_query": {"id": "c"}}, own,
        msg(22, text=None, sticker={"file_id": "s"}), msg(23, "/help"),
    ])
    d = make_delivery(fake, handler)
    d.start()
    await wait_for(lambda: d.last_update_id == 23)
    await d.stop()
    assert handler.await_count == 1 and handler.await_args.args[0]["update_id"] == 23
    assert d.updates_ignored == 3
    assert OffsetStore(settings.TELEGRAM_OFFSET_FILE, BOT_ID).load() == 23    # ignored ones are acknowledged


async def test_stale_updates_are_acknowledged_but_not_answered():
    handler = AsyncMock()
    fake = FakeTelegram(updates=[msg(30, date=time.time() - 3600), msg(31)])
    d = make_delivery(fake, handler)
    d.start()
    await wait_for(lambda: d.last_update_id == 31)
    await d.stop()
    assert [c.args[0]["update_id"] for c in handler.await_args_list] == [31]
    assert OffsetStore(settings.TELEGRAM_OFFSET_FILE, BOT_ID).load() == 31


async def test_failing_handler_does_not_block_later_updates():
    seen = []

    async def handler(update):
        seen.append(update["update_id"])
        if update["update_id"] == 40:
            raise RuntimeError(f"boom https://api.telegram.org/bot{FAKE_TOKEN}/sendMessage")

    fake = FakeTelegram(updates=[msg(40), msg(41)])
    d = make_delivery(fake, handler)
    d.start()
    await wait_for(lambda: d.last_successful_update is not None)
    await d.stop()
    assert seen == [40, 41]
    assert FAKE_SECRET_PART not in (d.last_error or "")           # error text is redacted


# ── 7. retry / backoff ────────────────────────────────────────────────────────

def test_backoff_grows_and_is_capped():
    fixed = lambda: 1.0                                            # no jitter reduction
    assert [compute_backoff(n, fixed) for n in range(8)] == [1, 2, 4, 8, 16, 32, 60, 60]
    assert 30 <= compute_backoff(6, lambda: 0.0) <= 60             # jitter stays within 50-100%


async def test_network_and_server_errors_retry_with_backoff_then_recover():
    handler = AsyncMock()
    fake = FakeTelegram(updates=[msg(50)])
    fake.script["getUpdates"] = [
        httpx.ConnectError(f"cannot connect to https://api.telegram.org/bot{FAKE_TOKEN}/getUpdates"),
        httpx.ReadTimeout("timed out"),
        FakeTelegram.err(502, "Bad Gateway"),
    ]
    d = make_delivery(fake, handler)
    d.start()
    await wait_for(lambda: handler.await_count == 1)
    await d.stop()
    assert len(d.delays) == 3
    assert d.delays[0] <= 1.0 and d.delays[2] > d.delays[0]        # grows (1 -> 2 -> 4, jittered)
    assert d.consecutive_failures == 0 and d.last_successful_poll
    assert FAKE_SECRET_PART not in (d.last_error or "")


async def test_rate_limit_honours_retry_after():
    fake = FakeTelegram()
    fake.script["getUpdates"] = [FakeTelegram.err(429, "Too Many Requests", retry_after=7)]
    d = make_delivery(fake)
    d.start()
    await wait_for(lambda: len(d.delays) == 1)
    await d.stop()
    assert d.delays[0] == 8.0                                      # retry_after + 1


async def test_invalid_token_stops_polling_without_retry_storm():
    fake = FakeTelegram()
    fake.script["getUpdates"] = [FakeTelegram.err(401, "Unauthorized")]
    d = make_delivery(fake)
    d.start()
    await wait_for(lambda: d.state == "error")
    assert d.polling_running is False and "token" in d.last_error.lower()
    assert len(fake.payloads("getUpdates")) == 1


async def test_startup_check_retries_when_telegram_unreachable():
    handler = AsyncMock()
    fake = FakeTelegram(updates=[msg(60)])
    fake.script["getMe"] = [httpx.ConnectError("down"), httpx.ConnectError("down")]
    d = make_delivery(fake, handler)
    d.start()
    await wait_for(lambda: handler.await_count == 1)
    await d.stop()
    assert len(d.delays) == 2                                      # two backoffs, then it worked


async def test_errors_and_logs_never_contain_the_token(caplog):
    caplog.set_level(logging.DEBUG)
    fake = FakeTelegram()
    fake.script["getUpdates"] = [
        FakeTelegram.err(500, f"internal error at /bot{FAKE_TOKEN}/getUpdates"),
        httpx.ConnectError(f"https://api.telegram.org/bot{FAKE_TOKEN}/getUpdates failed"),
    ]
    d = make_delivery(fake)
    d.start()
    await wait_for(lambda: len(d.delays) == 2)
    await d.stop()
    assert FAKE_SECRET_PART not in json.dumps(d.status())
    assert FAKE_SECRET_PART not in caplog.text
    assert "api.telegram.org" not in caplog.text                   # full URLs are never logged


# ── 8. every existing bot command, end to end with mocked Telegram ────────────

@pytest.fixture
def clean_user_state():
    for store in (tg_routes._user_languages, tg_routes._user_locations):
        store.clear()
    yield
    for store in (tg_routes._user_languages, tg_routes._user_locations):
        store.clear()


async def run_updates(fake, updates):
    """Deliver updates through the real polling pipeline into the REAL route handler."""
    fake.updates = list(updates)
    d = TelegramDelivery(
        client_factory=lambda: REAL_ASYNC_CLIENT(transport=httpx.MockTransport(fake)),
        sleep=Delays().sleep,
    )
    d.configure(tg_routes.handle_telegram_update)
    d.start()
    await wait_for(lambda: d.updates_received >= len(updates) and not fake.updates)
    await wait_for(lambda: d.updates_processed + d.updates_ignored >= len(updates))
    await d.stop()
    return d


COMMANDS = {
    "/start": lambda lang: tg_routes.get_text("welcome", lang),
    "/help": lambda lang: tg_routes.get_text("help", lang),
    "/about": lambda lang: tg_routes.get_text("about", lang),
    "/location": lambda lang: tg_routes.get_text("location_prompt", lang),
    "/facilities": lambda lang: tg_routes.get_text("facilities", lang),
}


@pytest.mark.parametrize("command", list(COMMANDS))
async def test_static_commands_reply_in_english(command, mock_network, clean_user_state):
    fake = mock_network(FakeTelegram())
    await run_updates(fake, [msg(100, command, user_id=501, chat_id=501)])
    assert len(fake.sent) == 1
    assert fake.sent[0]["chat_id"] == 501
    assert fake.sent[0]["text"] == COMMANDS[command]("en")


async def test_alerts_command(mock_network, clean_user_state):
    fake = mock_network(FakeTelegram())
    await run_updates(fake, [msg(101, "/alerts", user_id=502, chat_id=502)])
    assert "Active Alerts" in fake.sent[0]["text"]


async def test_weather_flood_heat_use_live_data_path(mock_network, clean_user_state):
    fake = mock_network(FakeTelegram())
    await run_updates(fake, [msg(110, "/weather", user_id=503, chat_id=503),
                             msg(111, "/flood", user_id=503, chat_id=503),
                             msg(112, "/heat", user_id=503, chat_id=503)])
    texts = [m["text"] for m in fake.sent]
    assert len(texts) == 3
    assert "Weather" in texts[0] and "31.5" in texts[0]            # parsed from mocked Open-Meteo
    assert "Flood Risk" in texts[1] and "Level:" in texts[1]
    assert "Heat Risk" in texts[2] and "Level:" in texts[2]
    assert all(FAKE_SECRET_PART not in t for t in texts)


async def test_weather_command_degrades_gracefully_when_weather_api_fails(mock_network, clean_user_state):
    fake = mock_network(FakeTelegram())
    fake.weather_status = 500
    await run_updates(fake, [msg(120, "/weather", user_id=504, chat_id=504)])
    assert "Unable to fetch weather" in fake.sent[0]["text"]


async def test_location_share_updates_city_and_replies(mock_network, clean_user_state):
    fake = mock_network(FakeTelegram())
    loc = msg(130, text=None, user_id=505, chat_id=505, location={"latitude": 18.52, "longitude": 73.86})
    await run_updates(fake, [loc])
    assert "Location received: Pune" in fake.sent[0]["text"]
    assert tg_routes._user_locations[505]["city"] == "Pune"


async def test_natural_language_weather_in_city(mock_network, clean_user_state):
    fake = mock_network(FakeTelegram())
    await run_updates(fake, [msg(140, "what is the weather in Pune", user_id=506, chat_id=506)])
    assert "Weather" in fake.sent[0]["text"] and "Pune" in fake.sent[0]["text"]


@pytest.mark.parametrize("text,expected_key", [
    ("is there flood danger", "Flood Risk"),
    ("it is so hot today", "Heat Risk"),
])
async def test_natural_language_risk_queries(text, expected_key, mock_network, clean_user_state):
    fake = mock_network(FakeTelegram())
    await run_updates(fake, [msg(150, text, user_id=507, chat_id=507)])
    assert expected_key in fake.sent[0]["text"]


async def test_emergency_shelter_and_fallback(mock_network, clean_user_state):
    fake = mock_network(FakeTelegram())
    await run_updates(fake, [msg(160, "emergency please", user_id=508, chat_id=508),
                             msg(161, "where is a shelter", user_id=508, chat_id=508),
                             msg(162, "tell me a joke", user_id=508, chat_id=508)])
    assert fake.sent[0]["text"] == tg_routes.get_text("emergency", "en")
    assert fake.sent[1]["text"] == tg_routes.get_text("facilities", "en")
    assert "I can help with weather" in fake.sent[2]["text"]


async def test_hindi_language_detection_and_replies(mock_network, clean_user_state):
    fake = mock_network(FakeTelegram())
    await run_updates(fake, [msg(170, "मदद", user_id=509, chat_id=509),
                             msg(171, "/start", user_id=509, chat_id=509)])
    assert fake.sent[0]["text"].startswith("मैं मदद कर सकता हूँ")
    assert fake.sent[1]["text"] == tg_routes.get_text("welcome", "hi")
    assert tg_routes._user_languages[509] == "hi"


async def test_assamese_language_detection_and_replies(mock_network, clean_user_state):
    fake = mock_network(FakeTelegram())
    await run_updates(fake, [msg(180, "কি খবৰ", user_id=510, chat_id=510),
                             msg(181, "/help", user_id=510, chat_id=510)])
    assert fake.sent[0]["text"].startswith("মই সহায় কৰিব পাৰো")
    assert fake.sent[1]["text"] == tg_routes.get_text("help", "as")
    assert tg_routes._user_languages[510] == "as"


async def test_command_with_bot_suffix_and_group_chat(mock_network, clean_user_state):
    fake = mock_network(FakeTelegram())
    await run_updates(fake, [msg(190, "/start@climovaBot", user_id=511, chat_id=-100200)])
    assert fake.sent[0]["chat_id"] == -100200
    assert fake.sent[0]["text"] == tg_routes.get_text("welcome", "en")


# ── 9. status endpoint ────────────────────────────────────────────────────────

async def test_status_endpoint_reports_mode_polling_and_hides_secrets(monkeypatch, mock_network):
    from httpx import ASGITransport
    from app.main import app
    from app.core.security import require_admin

    fake = mock_network(FakeTelegram(webhook_url=""))
    d = tg_routes.telegram_delivery
    monkeypatch.setattr(d, "polling_running", True)
    monkeypatch.setattr(d, "state", "polling")
    monkeypatch.setattr(d, "active_mode", "polling")
    monkeypatch.setattr(d, "last_error", f"oops https://api.telegram.org/bot{FAKE_TOKEN}/x")
    monkeypatch.setattr(d, "last_successful_update", "2026-12-13T10:00:00+00:00")
    app.dependency_overrides[require_admin] = lambda: {"role": "admin"}
    try:
        async with REAL_ASYNC_CLIENT(transport=ASGITransport(app=app), base_url="http://t") as c:
            r = await c.get("/api/v1/telegram/status")
    finally:
        app.dependency_overrides.pop(require_admin, None)
    body = r.json()
    assert r.status_code == 200
    assert body["connected"] is True and body["bot_username"] == "@climovaBot"
    assert body["mode_configured"] == "auto" and body["active_mode"] == "polling"
    assert body["polling_running"] is True and body["delivery_state"] == "polling"
    assert body["webhook_configured"] is False
    assert body["can_receive_messages"] is True
    assert body["last_successful_update"] == "2026-12-13T10:00:00+00:00"
    assert FAKE_SECRET_PART not in r.text and "api.telegram.org" not in r.text
    assert "<telegram-api-url>" in body["last_error"]


async def test_set_webhook_stops_polling_first_and_is_refused_in_polling_mode(monkeypatch, mock_network):
    from httpx import ASGITransport
    from app.main import app
    from app.core.security import require_admin
    fake = mock_network(FakeTelegram())
    app.dependency_overrides[require_admin] = lambda: {"role": "admin"}
    d = make_delivery(fake)
    monkeypatch.setattr(tg_routes, "telegram_delivery", d)
    try:
        # forced polling mode: refuse
        monkeypatch.setattr(settings, "TELEGRAM_MODE", "polling")
        async with REAL_ASYNC_CLIENT(transport=ASGITransport(app=app), base_url="http://t") as c:
            refused = await c.post("/api/v1/telegram/set-webhook", json={"webhook_url": "https://x.example.com/h"})
            assert refused.status_code == 409

            # auto mode: polling is stopped BEFORE setWebhook is called
            monkeypatch.setattr(settings, "TELEGRAM_MODE", "auto")
            d.start()
            await wait_for(lambda: d.polling_running)
            order = []
            orig_stop = d.stop

            async def tracking_stop(*a, **k):
                order.append("stop")
                await orig_stop(*a, **k)
            monkeypatch.setattr(d, "stop", tracking_stop)
            fake_set = fake.script.setdefault("setWebhook", [])
            fake_set.append(FakeTelegram.ok(True))
            ok = await c.post("/api/v1/telegram/set-webhook", json={"webhook_url": "https://x.example.com/h"})
        assert ok.status_code == 200 and ok.json()["success"] is True
        assert order == ["stop"] and d.polling_running is False
        assert d.active_mode == "webhook" and d.webhook_configured is True
    finally:
        app.dependency_overrides.pop(require_admin, None)
        await d.stop()


# ── 10. FastAPI lifespan wiring (startup begins polling, shutdown cancels it) ─

async def test_app_lifespan_starts_polling_and_cancels_it_on_shutdown(monkeypatch):
    from app.main import app, telegram_delivery as app_delivery

    fake = FakeTelegram()
    fake.hold_get_updates = True
    monkeypatch.setattr(app_delivery, "_client_factory",
                        lambda: REAL_ASYNC_CLIENT(transport=httpx.MockTransport(fake)))
    monkeypatch.setattr(app_delivery, "_sleep", Delays().sleep)
    app_delivery.reset_state()

    async with app.router.lifespan_context(app):
        # startup must not block on Telegram, and polling comes up in the background
        await wait_for(lambda: app_delivery.polling_running)
        assert app_delivery._handler is tg_routes.handle_telegram_update   # existing handler reused
        task = app_delivery._task
        assert task is not None and not task.done()

    # leaving the lifespan = application shutdown
    assert task.done() and app_delivery.polling_running is False
    assert fake.get_updates_cancelled is True
    app_delivery.reset_state()
