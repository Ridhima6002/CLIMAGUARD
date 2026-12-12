"""
CLIMAGUARD Telegram Bot Service

Uses Gemini 2.0 Flash Lite for natural language responses.
Commands (/weather, /flood, /heat) fetch live data and format directly.
Natural language queries go through Gemini with live data context.

Security:
  - TELEGRAM_BOT_TOKEN lives only in environment variable — never logged.
  - GEMINI_API_KEY lives only in environment variable — never logged.
  - Private message contents are not stored or logged.
  - Webhook secret header validated on every request.
"""
import logging
from datetime import datetime
from typing import Optional

from app.core.config import settings
from app.core.redaction import redact
from app.services.weather_service import fetch_open_meteo, parse_open_meteo_observation
from app.services.risk_engine import compute_flood_risk, compute_heat_risk

logger = logging.getLogger("climaguard.telegram")

# ── In-memory per-user state (resets on restart — use Redis for production) ───
_user_languages: dict[int, str] = {}
_user_locations: dict[int, dict] = {}
_user_histories: dict[int, list] = {}   # Gemini conversation history

DEFAULT_LAT = settings.DEFAULT_CITY_LAT
DEFAULT_LNG = settings.DEFAULT_CITY_LNG
DEFAULT_CITY = settings.DEFAULT_CITY_NAME


def get_user_lang(uid: int) -> str:
    return _user_languages.get(uid, "en")


def get_user_location(uid: int) -> dict:
    return _user_locations.get(uid, {"lat": DEFAULT_LAT, "lng": DEFAULT_LNG, "city": DEFAULT_CITY})


# ── Static response templates (commands that don't need Gemini) ───────────────
RESPONSES: dict[str, dict[str, str]] = {
    "welcome": {
        "en": (
            "👋 Welcome to *CLIMAGUARD* — Climate Intelligence, Early Warning & Community Resilience.\n\n"
            "I can provide:\n"
            "• 🌧️ Live weather · 🌊 Flood risk · 🌡️ Heat risk\n"
            "• 🏥 Facility guidance · 🚨 Active alerts\n"
            "• 📋 Incident reporting help\n\n"
            "Use /help to see commands, or just ask me anything.\n\n"
            "_I am an AI assistant. For life-threatening emergencies, call *112* immediately._"
        ),
        "hi": (
            "👋 *CLIMAGUARD* में आपका स्वागत है।\n\n"
            "/help से कमांड देखें या सीधे पूछें।\n\n"
            "_आपातकाल में: *112*_"
        ),
        "as": (
            "👋 *CLIMAGUARD*-ত আপোনাক স্বাগতম।\n\n"
            "/help ব্যৱহাৰ কৰক বা সোধক।\n\n"
            "_জৰুৰী: *112*_"
        ),
    },
    "help": {
        "en": (
            "📖 *Commands*\n\n"
            "/start — Welcome\n/help — This message\n"
            "/weather — Current weather\n/flood — Flood risk\n"
            "/heat — Heat risk\n/location — Set location\n"
            "/facilities — Essential facilities\n/alerts — Active alerts\n"
            "/about — About CLIMAGUARD\n\n"
            "💡 Share your 📍 location for local information.\n"
            "💬 Ask anything in English, हिन्दी, or অসমীয়া.\n\n"
            "_Emergency: 112 · BMC Mumbai: 1916_"
        ),
        "hi": "📖 *कमांड*\n\n/weather /flood /heat /location /facilities /alerts /about\n\nआपातकाल: 112",
        "as": "📖 *কমাণ্ড*\n\n/weather /flood /heat /location /facilities /alerts /about\n\nজৰুৰী: 112",
    },
    "about": {
        "en": (
            "ℹ️ *CLIMAGUARD*\n\n"
            "Climate Intelligence, Early Warning & Community Resilience Network.\n\n"
            "• Pilot city: Mumbai, Maharashtra, India\n"
            "• AI: Gemini 2.0 Flash Lite · Weather: Open-Meteo\n"
            "• Detect. Alert. Guide. Respond.\n\n"
            "⚠️ Risk scores are prototype estimates — not official government warnings.\n\n"
            "_Powered by Google Gemini + Open-Meteo_"
        ),
    },
    "location_prompt": {
        "en": (
            "📍 *Share your location*\n\n"
            "1. Tap the 📎 attachment button\n"
            "2. Select 'Location' and share\n\n"
            "Or tell me a city: _'Weather in Guwahati'_\n\n"
            "⚠️ Location sharing is optional and voluntary."
        ),
    },
    "facilities": {
        "en": (
            "🏥 *Essential Facilities*\n\n"
            "To find facilities, please share your 📍 location first.\n\n"
            "Available types: 🏠 Shelters · 🏥 Hospitals\n"
            "💧 Water points · ❄️ Cooling centres · 🍱 Food distribution\n\n"
            "⚠️ Facility records are sample data — always confirm with local authorities.\n\n"
            "_BMC Mumbai Helpline: 1916_"
        ),
    },
    "alerts": {
        "en": "🔔 *Active Alerts*\n\nNo active published alerts at this time.\n\n_For full alert dashboard: use the CLIMAGUARD web platform._",
    },
    "prototype_disclaimer": {
        "en": "\n\n⚠️ _Prototype estimate — not an official government warning._",
    },
}


def get_text(key: str, lang: str = "en") -> str:
    section = RESPONSES.get(key, {})
    return section.get(lang) or section.get("en") or f"[{key}]"


# ── Live weather / risk formatters ────────────────────────────────────────────

async def get_weather_text(lat: float, lng: float, city: str, lang: str = "en") -> str:
    try:
        raw = await fetch_open_meteo(lat, lng)
        obs = parse_open_meteo_observation(raw)
        t = obs.get("temperature_c", "?")
        fl = obs.get("feels_like_c", "?")
        hum = obs.get("humidity_pct", "?")
        wind = obs.get("wind_speed_kmh", "?")
        rain = obs.get("precipitation_mm_1h", 0)
        ts = datetime.utcnow().strftime("%H:%M UTC")

        if lang == "hi":
            return (
                f"🌤️ *{city} — मौसम*\n\n"
                f"🌡️ तापमान: *{t}°C* (महसूस: {fl}°C)\n"
                f"💧 नमी: *{hum}%* · 💨 हवा: *{wind} km/h*\n"
                f"🌧️ वर्षा: *{rain} mm/h*\n\n"
                f"_Open-Meteo · {ts}_"
            )
        return (
            f"🌤️ *Weather — {city}*\n\n"
            f"🌡️ Temp: *{t}°C* (feels like {fl}°C)\n"
            f"💧 Humidity: *{hum}%* · 💨 Wind: *{wind} km/h*\n"
            f"🌧️ Precipitation: *{rain} mm/h*\n\n"
            f"_Source: Open-Meteo · {ts}_\n"
            f"_Not a substitute for official IMD forecasts._"
        )
    except Exception as e:
        logger.warning(f"Weather fetch failed: {redact(e)}")
        return f"⚠️ Unable to fetch weather for {city}. Please try again shortly."


async def get_risk_text(lat: float, lng: float, city: str, risk_type: str, lang: str = "en") -> str:
    EMOJI = {"low": "🟢", "moderate": "🟡", "high": "🟠", "critical": "🔴"}
    try:
        raw = await fetch_open_meteo(lat, lng)
        obs = parse_open_meteo_observation(raw)

        if risk_type == "flood":
            risk = compute_flood_risk("tg", city,
                precipitation_mm_1h=obs.get("precipitation_mm_1h"),
                precipitation_mm_24h=obs.get("precipitation_mm_24h"))
            r = risk["overall_risk"]
            em = EMOJI.get(r["level"], "⚪")
            if lang == "hi":
                return f"🌊 *{city} — बाढ़ जोखिम*\n\n{em} स्तर: *{r['level'].upper()}* ({r['value']}/100)\n\n⚠️ _प्रोटोटाइप अनुमान।_"
            return (
                f"🌊 *Flood Risk — {city}*\n\n"
                f"{em} Level: *{r['level'].upper()}* ({r['value']}/100)\n"
                f"🌧️ Rain (1h): {obs.get('precipitation_mm_1h', 0)} mm"
                + get_text("prototype_disclaimer", lang)
            )
        else:
            risk = compute_heat_risk("tg", city,
                temperature_c=obs.get("temperature_c") or 30.0,
                feels_like_c=obs.get("feels_like_c"),
                humidity_pct=obs.get("humidity_pct"))
            r = risk["overall_risk"]
            em = EMOJI.get(r["level"], "⚪")
            if lang == "hi":
                return f"🌡️ *{city} — गर्मी जोखिम*\n\n{em} स्तर: *{r['level'].upper()}* ({r['value']}/100)\n\n⚠️ _प्रोटोटाइप अनुमान।_"
            return (
                f"🌡️ *Heat Risk — {city}*\n\n"
                f"{em} Level: *{r['level'].upper()}* ({r['value']}/100)\n"
                f"🌡️ Temp: {obs.get('temperature_c', '?')}°C · 💧 Humidity: {obs.get('humidity_pct', '?')}%"
                + get_text("prototype_disclaimer", lang)
            )
    except Exception as e:
        logger.warning(f"Risk fetch failed: {redact(e)}")
        return f"⚠️ Unable to compute {risk_type} risk for {city}. Please try again."


# ── Send a Telegram message ───────────────────────────────────────────────────

async def send_telegram_message(chat_id: int, text: str, parse_mode: str = "Markdown") -> bool:
    if not settings.TELEGRAM_BOT_TOKEN:
        logger.warning("TELEGRAM_BOT_TOKEN not configured")
        return False
    try:
        import httpx
        # Suppress httpx request logging to avoid token appearing in URL logs
        import logging as _logging
        _logging.getLogger("httpx").setLevel(_logging.WARNING)

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendMessage",
                json={"chat_id": chat_id, "text": text, "parse_mode": parse_mode,
                      "disable_web_page_preview": True},
            )
            return resp.is_success
    except Exception as e:
        logger.error(f"Failed to send Telegram message to chat {chat_id}: {redact(e)}")
        return False


# ── Bot stats ─────────────────────────────────────────────────────────────────

class BotStats:
    def __init__(self):
        self.messages_processed = 0
        self.started_at = datetime.utcnow().isoformat()
        self.last_update: Optional[str] = None
        self.bot_name: Optional[str] = None
        self.bot_username: Optional[str] = None
        self.webhook_configured = False

    def record(self):
        self.messages_processed += 1
        self.last_update = datetime.utcnow().isoformat()

    # Alias for backward compatibility with the route file
    record_message = record


bot_stats = BotStats()


# ── Webhook secret validation ─────────────────────────────────────────────────

def validate_telegram_webhook_secret(received: str, configured: str) -> bool:
    import hmac
    if not configured:
        return True
    if not received:
        return False
    return hmac.compare_digest(received.encode(), configured.encode())


# ── Main update handler ───────────────────────────────────────────────────────

async def handle_telegram_update(update: dict) -> None:
    bot_stats.record()

    message = update.get("message") or update.get("edited_message")
    if not message:
        return

    chat_id: int = message["chat"]["id"]
    user_id: int = message.get("from", {}).get("id", chat_id)
    lang = get_user_lang(user_id)
    loc_data = get_user_location(user_id)

    # ── Location share ──────────────────────────────────────────────────────
    if "location" in message:
        tg_lat = message["location"]["latitude"]
        tg_lng = message["location"]["longitude"]
        try:
            import httpx
            async with httpx.AsyncClient(timeout=8.0) as client:
                r = await client.get(
                    "https://nominatim.openstreetmap.org/reverse",
                    params={"lat": tg_lat, "lon": tg_lng, "format": "json", "zoom": "10", "addressdetails": "1"},
                    headers={"User-Agent": "CLIMAGUARD/1.0"},
                )
                geo = r.json() if r.is_success else {}
        except Exception:
            geo = {}

        addr = geo.get("address", {})
        city_name = (addr.get("city") or addr.get("town") or addr.get("village") or
                     addr.get("municipality") or f"{tg_lat:.4f}°, {abs(tg_lng):.4f}°")

        _user_locations[user_id] = {"lat": tg_lat, "lng": tg_lng, "city": city_name}
        weather_text = await get_weather_text(tg_lat, tg_lng, city_name, lang)
        await send_telegram_message(chat_id, f"📍 *Location received: {city_name}*\n\n{weather_text}")
        return

    # ── Text message ────────────────────────────────────────────────────────
    text = (message.get("text") or "").strip()
    if not text:
        return

    # Auto-detect language from script
    if any(c in text for c in "अआइईउऊएऐओऔकखगघचछजझटठडढणतथदधनपफबभमयरलवशषसह"):
        _user_languages[user_id] = "hi"; lang = "hi"
    elif any(c in text for c in "অআইউএওকখগঘচছজঝটডণতদনপবমযৰলৱশসহ"):
        _user_languages[user_id] = "as"; lang = "as"

    cmd = text.split()[0].lower().split("@")[0] if text.startswith("/") else None

    # Hard-coded commands (instant, no AI)
    if cmd == "/start":
        return await send_telegram_message(chat_id, get_text("welcome", lang))
    if cmd == "/help":
        return await send_telegram_message(chat_id, get_text("help", lang))
    if cmd == "/about":
        return await send_telegram_message(chat_id, get_text("about", lang))
    if cmd == "/location":
        return await send_telegram_message(chat_id, get_text("location_prompt", lang))
    if cmd == "/facilities":
        return await send_telegram_message(chat_id, get_text("facilities", lang))
    if cmd == "/alerts":
        return await send_telegram_message(chat_id, get_text("alerts", lang))

    # Data commands — fetch live data, format directly
    if cmd == "/weather":
        reply = await get_weather_text(loc_data["lat"], loc_data["lng"], loc_data["city"], lang)
        return await send_telegram_message(chat_id, reply)
    if cmd == "/flood":
        reply = await get_risk_text(loc_data["lat"], loc_data["lng"], loc_data["city"], "flood", lang)
        return await send_telegram_message(chat_id, reply)
    if cmd == "/heat":
        reply = await get_risk_text(loc_data["lat"], loc_data["lng"], loc_data["city"], "heat", lang)
        return await send_telegram_message(chat_id, reply)

    # Natural language → Gemini with live context
    try:
        raw = await fetch_open_meteo(loc_data["lat"], loc_data["lng"])
        obs = parse_open_meteo_observation(raw)
        flood_r = compute_flood_risk("tg", loc_data["city"],
            precipitation_mm_1h=obs.get("precipitation_mm_1h"),
            precipitation_mm_24h=obs.get("precipitation_mm_24h"))
        heat_r = compute_heat_risk("tg", loc_data["city"],
            temperature_c=obs.get("temperature_c") or 30.0,
            feels_like_c=obs.get("feels_like_c"),
            humidity_pct=obs.get("humidity_pct"))
        data_ok = True
    except Exception:
        obs, flood_r, heat_r = {}, {}, {}
        data_ok = False

    from app.services.gemini_service import build_context, ask_gemini
    context = build_context(
        city=loc_data["city"], lat=loc_data["lat"], lng=loc_data["lng"],
        weather=obs if data_ok else None,
        flood_risk=flood_r if data_ok else None,
        heat_risk=heat_r if data_ok else None,
    )

    reply = await ask_gemini(
        user_message=text,
        context=context,
        language=lang,
        conversation_history=_user_histories.get(user_id),
    )

    # Update conversation history
    history = _user_histories.setdefault(user_id, [])
    history.append({"role": "user", "content": text})
    history.append({"role": "model", "content": reply})
    if len(history) > 10:
        _user_histories[user_id] = history[-10:]

    await send_telegram_message(chat_id, reply)
