"""
/api/v1/telegram — Telegram Bot webhook + management endpoints

POST /api/v1/telegram/webhook   — Receives updates from Telegram
GET  /api/v1/telegram/status    — Bot health (admin only, never shows token)
POST /api/v1/telegram/set-webhook — Configure webhook URL (admin only)
POST /api/v1/telegram/test-message — Send a test message (admin only)

Local development uses long polling (app/services/telegram_poller.py), started
automatically at app startup when Telegram has no webhook registered.

Security:
  - Token is NEVER returned in any response.
  - Webhook secret header validated on every update.
  - Private message content is not logged.
"""
import logging
from typing import Optional
from fastapi import APIRouter, Request, HTTPException, Header, Depends, BackgroundTasks
from pydantic import BaseModel

from app.core.config import settings
from app.core.redaction import redact
from app.services.telegram_poller import telegram_delivery
from app.core.security import require_admin
from app.services.telegram_bot import (
    bot_stats, validate_telegram_webhook_secret,
    get_weather_text, get_risk_text, get_text,
)

logger = logging.getLogger("climaguard.telegram.routes")
router = APIRouter(prefix="/telegram", tags=["telegram"])


# ── Default location: Mumbai (used when no location is shared) ─────────────────
DEFAULT_LAT = settings.DEFAULT_CITY_LAT
DEFAULT_LNG = settings.DEFAULT_CITY_LNG
DEFAULT_CITY = settings.DEFAULT_CITY_NAME

# User language preference store (in-memory, resets on restart)
# In production this would be in Redis or the database
_user_languages: dict[int, str] = {}
# User last known location (in-memory)
_user_locations: dict[int, dict] = {}


def get_user_lang(user_id: int) -> str:
    return _user_languages.get(user_id, "en")


def get_user_location(user_id: int) -> dict:
    return _user_locations.get(user_id, {
        "lat": DEFAULT_LAT, "lng": DEFAULT_LNG, "city": DEFAULT_CITY
    })


async def send_telegram_message(
    chat_id: int,
    text: str,
    parse_mode: str = "Markdown",
) -> bool:
    """Send a message via the Telegram Bot API."""
    if not settings.TELEGRAM_BOT_TOKEN:
        logger.warning("TELEGRAM_BOT_TOKEN not configured — cannot send message")
        return False
    try:
        import httpx
        url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendMessage"
        payload = {
            "chat_id": chat_id,
            "text": text,
            "parse_mode": parse_mode,
            "disable_web_page_preview": True,
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json=payload)
            if not resp.is_success:
                logger.warning(f"Telegram API error {resp.status_code}: {redact(resp.text[:200])}")
            return resp.is_success
    except Exception as e:
        logger.error(f"Failed to send Telegram message: {redact(e)}")
        return False


async def handle_telegram_update(update: dict) -> None:
    """
    Process a single Telegram update.
    Handles commands, text messages, and location shares.
    """
    bot_stats.record_message()

    # Extract message
    message = update.get("message") or update.get("edited_message")
    if not message:
        return  # Ignore non-message updates (callbacks, channel posts, etc.)

    chat_id: int = message["chat"]["id"]
    user_id: int = message["from"]["id"] if "from" in message else chat_id
    lang = get_user_lang(user_id)
    loc_data = get_user_location(user_id)

    # ── Location share ──────────────────────────────────────────────────────
    if "location" in message:
        tg_lat = message["location"]["latitude"]
        tg_lng = message["location"]["longitude"]
        # Reverse geocode (use Open-Meteo for city name)
        try:
            import httpx
            params = {
                "lat": tg_lat, "lon": tg_lng,
                "format": "json", "zoom": "10", "addressdetails": "1"
            }
            async with httpx.AsyncClient(timeout=8.0) as client:
                r = await client.get("https://nominatim.openstreetmap.org/reverse",
                                     params=params,
                                     headers={"User-Agent": "CLIMAGUARD/1.0"})
                geo = r.json() if r.is_success else {}
        except Exception:
            geo = {}

        addr = geo.get("address", {})
        city_name = (
            addr.get("city") or addr.get("town") or
            addr.get("village") or addr.get("municipality") or
            f"{tg_lat:.4f}°N, {abs(tg_lng):.4f}°"
        )

        _user_locations[user_id] = {"lat": tg_lat, "lng": tg_lng, "city": city_name}
        loc_data = _user_locations[user_id]

        weather_text = await get_weather_text(tg_lat, tg_lng, city_name, lang)
        await send_telegram_message(chat_id,
            f"📍 *Location received: {city_name}*\n\n{weather_text}")
        return

    # ── Text / commands ─────────────────────────────────────────────────────
    text = (message.get("text") or "").strip()
    if not text:
        return

    # Language detection from message text
    if any(c in text for c in "अआइईउऊएऐओऔकखगघचछजझटठडढणतथदधनपफबभमयरलवशषसह"):
        _user_languages[user_id] = "hi"
        lang = "hi"
    elif any(c in text for c in "অআইউএওকখগঘচছজঝটডণতদনপবমযৰলৱশসহ"):
        _user_languages[user_id] = "as"
        lang = "as"

    command = text.split()[0].lower().split("@")[0] if text.startswith("/") else None
    lower = text.lower()

    # ── Commands ─────────────────────────────────────────────────────────────
    if command == "/start":
        await send_telegram_message(chat_id, get_text("welcome", lang))

    elif command == "/help":
        await send_telegram_message(chat_id, get_text("help", lang))

    elif command == "/about":
        await send_telegram_message(chat_id, get_text("about", lang))

    elif command == "/location":
        await send_telegram_message(chat_id, get_text("location_prompt", lang))

    elif command == "/weather":
        reply = await get_weather_text(loc_data["lat"], loc_data["lng"], loc_data["city"], lang)
        await send_telegram_message(chat_id, reply)

    elif command == "/flood":
        reply = await get_risk_text(loc_data["lat"], loc_data["lng"], loc_data["city"], "flood", lang)
        await send_telegram_message(chat_id, reply)

    elif command == "/heat":
        reply = await get_risk_text(loc_data["lat"], loc_data["lng"], loc_data["city"], "heat", lang)
        await send_telegram_message(chat_id, reply)

    elif command == "/alerts":
        await send_telegram_message(chat_id,
            "🔔 *Active Alerts*\n\nNo active published alerts at this time.\n\n"
            "_For the full alert dashboard, use the CLIMAGUARD web platform._"
        )

    elif command == "/facilities":
        await send_telegram_message(chat_id, get_text("facilities", lang))

    # ── Natural language queries ──────────────────────────────────────────────
    elif any(w in lower for w in ["weather", "mausam", "baarish", "মৌসুম", "मौसम"]):
        # Try to extract a city name after "in" or "for"
        city_override = _extract_city_from_text(text)
        if city_override:
            coords = await _geocode_city(city_override)
            if coords:
                _user_locations[user_id] = {**coords, "city": city_override}
                reply = await get_weather_text(coords["lat"], coords["lng"], city_override, lang)
            else:
                reply = await get_weather_text(loc_data["lat"], loc_data["lng"], loc_data["city"], lang)
        else:
            reply = await get_weather_text(loc_data["lat"], loc_data["lng"], loc_data["city"], lang)
        await send_telegram_message(chat_id, reply)

    elif any(w in lower for w in ["flood", "baadh", "bाढ़", "বানপানী", "waterlog"]):
        reply = await get_risk_text(loc_data["lat"], loc_data["lng"], loc_data["city"], "flood", lang)
        await send_telegram_message(chat_id, reply)

    elif any(w in lower for w in ["heat", "hot", "garm", "তাপ", "garmi"]):
        reply = await get_risk_text(loc_data["lat"], loc_data["lng"], loc_data["city"], "heat", lang)
        await send_telegram_message(chat_id, reply)

    elif any(w in lower for w in ["emergency", "112", "ambulance", "help", "sos", "urgent", "जरूरी", "আপদকালীন"]):
        await send_telegram_message(chat_id, get_text("emergency", lang))

    elif any(w in lower for w in ["shelter", "hospital", "water", "facility", "facilities", "cooling", "आश्रय"]):
        await send_telegram_message(chat_id, get_text("facilities", lang))

    else:
        # Fallback
        fallback = {
            "en": (
                "I can help with weather, flood risk, heat risk, facilities, and emergency contacts.\n\n"
                "Try: /weather /flood /heat /facilities /help\n\n"
                "Or share your 📍 location for localised information.\n\n"
                "_For life-threatening emergencies, call 112._"
            ),
            "hi": "मैं मदद कर सकता हूँ: /weather /flood /heat /help\n\nआपातकाल: 112",
            "as": "মই সহায় কৰিব পাৰো: /weather /flood /heat /help\n\nজৰুৰী: 112",
        }
        await send_telegram_message(chat_id, fallback.get(lang, fallback["en"]))


def _extract_city_from_text(text: str) -> Optional[str]:
    """Simple extraction of city name after 'in' or 'for'."""
    lower = text.lower()
    for marker in [" in ", " for ", " at "]:
        idx = lower.find(marker)
        if idx != -1:
            candidate = text[idx + len(marker):].strip().split()[0].capitalize()
            if len(candidate) > 2:
                return candidate
    return None


async def _geocode_city(city_name: str) -> Optional[dict]:
    """Quick geocode a city name via Open-Meteo."""
    try:
        import httpx
        params = {"name": city_name, "count": "1", "language": "en", "format": "json"}
        async with httpx.AsyncClient(timeout=6.0) as client:
            r = await client.get("https://geocoding-api.open-meteo.com/v1/search", params=params)
            data = r.json()
            results = data.get("results", [])
            if results:
                return {"lat": results[0]["latitude"], "lng": results[0]["longitude"]}
    except Exception:
        pass
    return None


# ── Webhook endpoint ──────────────────────────────────────────────────────────

@router.post("/webhook")
async def telegram_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_telegram_bot_api_secret_token: Optional[str] = Header(None),
):
    """
    Receives Telegram webhook updates.
    Validates secret header, processes update in background.
    """
    if not settings.TELEGRAM_BOT_TOKEN:
        raise HTTPException(status_code=503, detail="Telegram bot not configured.")

    secret = settings.TELEGRAM_WEBHOOK_SECRET
    if settings.is_production and not secret:
        # Fail closed: an unauthenticated webhook lets anyone forge bot updates.
        logger.error("TELEGRAM_WEBHOOK_SECRET is not set; rejecting webhook request in production.")
        raise HTTPException(status_code=503, detail="Webhook secret is not configured on the server.")

    # Verify the secret header (always when a secret is configured; mandatory in production)
    if secret:
        if not x_telegram_bot_api_secret_token or not validate_telegram_webhook_secret(
            x_telegram_bot_api_secret_token, secret
        ):
            raise HTTPException(status_code=403, detail="Invalid webhook secret.")

    # Polling and webhook delivery must never run at the same time.
    if not telegram_delivery.webhook_delivery_allowed():
        raise HTTPException(
            status_code=409,
            detail="Webhook delivery is disabled while long polling is active.",
        )

    try:
        update = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON body.")

    # Process in background so Telegram doesn't time out. process_update() dedupes
    # (Telegram retries), drops unsupported/bot updates, then calls handle_telegram_update.
    background_tasks.add_task(telegram_delivery.process_update, update, "webhook")

    return {"ok": True}


# ── Admin status endpoint ─────────────────────────────────────────────────────

@router.get("/status")
async def telegram_status(actor: dict = Depends(require_admin)):
    """
    Returns Telegram bot connection status.
    NEVER returns the actual bot token.
    """
    is_configured = bool(settings.TELEGRAM_BOT_TOKEN)

    if not is_configured:
        return {
            "configured": False,
            "message": "TELEGRAM_BOT_TOKEN is not set in environment variables.",
            "bot_name": None,
            "bot_username": None,
            "webhook_configured": False,
            "last_update": None,
            "messages_processed": 0,
            "mode_configured": settings.telegram_mode,
            "active_mode": "none",
            "delivery_state": "disabled",
            "polling_running": False,
            "can_receive_messages": False,
        }

    # Fetch bot info from Telegram API (safely)
    bot_info = {}
    if is_configured:
        try:
            import httpx
            async with httpx.AsyncClient(timeout=5.0) as client:
                r = await client.get(
                    f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/getMe"
                )
                if r.is_success:
                    data = r.json()
                    if data.get("ok"):
                        bot_info = data["result"]
                        bot_stats.bot_name = bot_info.get("first_name")
                        bot_stats.bot_username = bot_info.get("username")
        except Exception as e:
            logger.warning(f"Could not fetch bot info: {redact(e)}")

    # Ask Telegram for the REAL webhook state instead of trusting an in-memory
    # flag (which resets on restart and can't see changes made elsewhere).
    webhook = await _fetch_webhook_info()
    if webhook["source"] == "telegram":
        bot_stats.webhook_configured = webhook["configured"]

    return {
        "configured": True,
        "connected": bool(bot_info),
        "bot_name": bot_stats.bot_name,
        "bot_username": f"@{bot_stats.bot_username}" if bot_stats.bot_username else None,
        # True only when Telegram itself reports a webhook URL. None = could not verify.
        "webhook_configured": webhook["configured"],
        "webhook_status_source": webhook["source"],          # "telegram" | "unavailable"
        "webhook_host": webhook["host"],                     # domain only, never the full URL
        "webhook_pending_updates": webhook["pending_updates"],
        "webhook_last_error": webhook["last_error"],
        **telegram_delivery.status(),
        "polling_available": settings.telegram_mode != "webhook",
        "can_receive_messages": telegram_delivery.polling_running or webhook["configured"] is True,
        "last_update": bot_stats.last_update,
        "messages_processed": bot_stats.messages_processed,
        "started_at": bot_stats.started_at,
        # Token is NEVER included
    }


async def _fetch_webhook_info() -> dict:
    """Query Telegram getWebhookInfo. Never returns or logs the token."""
    result = {"configured": None, "source": "unavailable", "host": None,
              "pending_updates": None, "last_error": None}
    try:
        import httpx
        from urllib.parse import urlparse
        async with httpx.AsyncClient(timeout=5.0) as client:
            r = await client.get(
                f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/getWebhookInfo"
            )
        data = r.json() if r.is_success else {}
        if data.get("ok"):
            info = data.get("result") or {}
            url = info.get("url") or ""
            result.update(
                configured=bool(url),
                source="telegram",
                host=urlparse(url).hostname if url else None,
                pending_updates=info.get("pending_update_count"),
                last_error=redact(info["last_error_message"]) if info.get("last_error_message") else None,
            )
        else:
            logger.warning(f"getWebhookInfo failed with HTTP {r.status_code}")
    except Exception as e:
        logger.warning(f"Could not fetch webhook info: {redact(e)}")
    return result


# ── Set webhook ───────────────────────────────────────────────────────────────

class SetWebhookRequest(BaseModel):
    webhook_url: str  # e.g. https://yourdomain.com/api/v1/telegram/webhook


@router.post("/set-webhook")
async def set_webhook(
    payload: SetWebhookRequest,
    actor: dict = Depends(require_admin),
):
    """
    Configure the Telegram webhook URL (production delivery).
    Polling is stopped first so the two delivery modes never run together.
    """
    if not settings.TELEGRAM_BOT_TOKEN:
        raise HTTPException(status_code=503, detail="TELEGRAM_BOT_TOKEN not configured.")

    if not payload.webhook_url.startswith("https://"):
        raise HTTPException(status_code=422, detail="Webhook URL must use HTTPS.")

    if settings.is_production and not settings.TELEGRAM_WEBHOOK_SECRET:
        raise HTTPException(
            status_code=422,
            detail="TELEGRAM_WEBHOOK_SECRET must be set before registering a webhook in production.",
        )

    if settings.telegram_mode == "polling":
        raise HTTPException(
            status_code=409,
            detail="TELEGRAM_MODE=polling: webhook registration is disabled. "
                   "Set TELEGRAM_MODE=auto or webhook to use a webhook.",
        )

    # Stop polling BEFORE Telegram starts pushing updates to the webhook.
    was_polling = telegram_delivery.polling_running
    await telegram_delivery.stop()

    try:
        import httpx
        params: dict = {
            "url": payload.webhook_url,
            "allowed_updates": ["message", "edited_message"],
            "drop_pending_updates": True,
        }
        if settings.TELEGRAM_WEBHOOK_SECRET:
            params["secret_token"] = settings.TELEGRAM_WEBHOOK_SECRET

        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.post(
                f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/setWebhook",
                json=params,
            )
            data = r.json()

        if data.get("ok"):
            bot_stats.webhook_configured = True
            telegram_delivery.note_webhook_registered()
            return {"success": True, "description": data.get("description")}
        if was_polling:
            telegram_delivery.start()   # registration failed: resume polling
        return {"success": False, "description": redact(data.get("description"))}
    except Exception as e:
        if was_polling:
            telegram_delivery.start()
        raise HTTPException(status_code=503, detail=f"Telegram API error: {redact(e)}")


# ── Test message ──────────────────────────────────────────────────────────────

class TestMessageRequest(BaseModel):
    chat_id: int
    message: str = "✅ CLIMAGUARD Telegram integration is working correctly."


@router.post("/test-message")
async def send_test_message(
    payload: TestMessageRequest,
    actor: dict = Depends(require_admin),
):
    """Send a test message to a chat ID (admin only)."""
    if not settings.TELEGRAM_BOT_TOKEN:
        raise HTTPException(status_code=503, detail="TELEGRAM_BOT_TOKEN not configured.")

    success = await send_telegram_message(payload.chat_id, payload.message)
    if success:
        return {"sent": True, "chat_id": payload.chat_id}
    raise HTTPException(status_code=503, detail="Failed to send test message. Check chat_id and bot permissions.")
