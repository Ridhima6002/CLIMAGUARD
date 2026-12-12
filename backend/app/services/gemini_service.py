"""
CLIMAGUARD Gemini AI Service

Powers both the Telegram bot and (optionally) the web assistant.
Model: gemini-2.0-flash-lite

Grounding rules:
  - Responses are always grounded in real platform data (live weather + risk).
  - The model is given a system prompt with current conditions.
  - The model is NEVER asked to invent facilities, risk values, or official warnings.
  - Risk values always carry the prototype disclaimer.
  - Emergency contacts are always included when relevant.

Security:
  - API key lives only in GEMINI_API_KEY env variable.
  - Key is never logged or returned.
"""
import logging
from typing import Optional

logger = logging.getLogger("climaguard.gemini")

# System prompt template — injected with live data before each call
SYSTEM_PROMPT = """You are CLIMAGUARD's climate intelligence assistant.
You help citizens and responders understand climate risk in their city.

CURRENT PLATFORM DATA (injected live):
{context}

STRICT RULES:
1. Only use the data provided above. Do not invent numbers, facilities, or warnings.
2. Always label risk scores as "prototype estimates — not official government warnings."
3. For life-threatening emergencies, always direct users to call 112 (India).
4. Keep responses concise and clear — this is used in Telegram and a web chat.
5. Support English, Hindi (हिन्दी), and Assamese (অসমীয়া) — respond in the user's language.
6. Never claim to be a human. Identify yourself as CLIMAGUARD's AI assistant.
7. Never fabricate hospital locations, shelter capacities, or emergency services.
8. If asked about something outside your data, say so honestly.

EMERGENCY CONTACTS (India):
- 112: National Emergency
- 102: Ambulance
- 101: Fire Brigade
- 1916: BMC Mumbai Helpline

You are grounded, helpful, calm, and clear.
"""


async def ask_gemini(
    user_message: str,
    context: str,
    language: str = "en",
    conversation_history: Optional[list] = None,
) -> str:
    """
    Send a message to Gemini and return the response.
    Falls back to rule-based response if Gemini is unavailable.
    """
    from app.core.config import settings
    from app.core.redaction import redact

    if not settings.GEMINI_API_KEY:
        logger.warning("GEMINI_API_KEY not set — falling back to rule-based responses")
        return _fallback_response(user_message, language)

    try:
        import google.generativeai as genai

        genai.configure(api_key=settings.GEMINI_API_KEY)
        model = genai.GenerativeModel(
            model_name=settings.GEMINI_MODEL,
            system_instruction=SYSTEM_PROMPT.format(context=context),
        )

        # Build conversation history for context
        history = []
        if conversation_history:
            for entry in conversation_history[-6:]:  # last 3 exchanges
                history.append({"role": entry["role"], "parts": [entry["content"]]})

        chat = model.start_chat(history=history)
        response = await chat.send_message_async(user_message)
        return response.text

    except Exception as e:
        logger.error(f"Gemini API error: {redact(e)}")
        return _fallback_response(user_message, language)


def _fallback_response(query: str, lang: str = "en") -> str:
    """Rule-based fallback when Gemini is unavailable."""
    q = query.lower()
    if any(w in q for w in ["weather", "mausam", "মৌসুম", "मौसम"]):
        return {"en": "Use /weather for current conditions.", "hi": "/weather कमांड का उपयोग करें।", "as": "/weather ব্যৱহাৰ কৰক।"}.get(lang, "Use /weather")
    if any(w in q for w in ["flood", "बाढ़", "বানপানী"]):
        return {"en": "Use /flood for flood risk.", "hi": "/flood कमांड का उपयोग करें।"}.get(lang, "Use /flood")
    if any(w in q for w in ["heat", "गर्मी", "তাপ"]):
        return {"en": "Use /heat for heat risk.", "hi": "/heat कमांड का उपयोग करें।"}.get(lang, "Use /heat")
    return {"en": "I can help with weather, flood risk, and heat risk. Try /help", "hi": "/help देखें।", "as": "/help চাওক।"}.get(lang, "/help")


def build_context(
    city: str,
    lat: float,
    lng: float,
    weather: Optional[dict] = None,
    flood_risk: Optional[dict] = None,
    heat_risk: Optional[dict] = None,
) -> str:
    """Build the context string injected into the Gemini system prompt."""
    lines = [f"City: {city} (lat={lat:.4f}, lng={lng:.4f})"]

    if weather:
        lines.append(f"Temperature: {weather.get('temperature_c', '?')}°C (feels like {weather.get('feels_like_c', '?')}°C)")
        lines.append(f"Humidity: {weather.get('humidity_pct', '?')}%")
        lines.append(f"Wind: {weather.get('wind_speed_kmh', '?')} km/h")
        lines.append(f"Precipitation (1h): {weather.get('precipitation_mm_1h', 0)} mm")
        lines.append(f"Source: Open-Meteo (live observation)")

    if flood_risk:
        r = flood_risk.get("overall_risk", {})
        lines.append(f"Flood Risk: {r.get('level', '?').upper()} ({r.get('value', '?')}/100) [PROTOTYPE ESTIMATE]")
        lines.append(f"Flood model: {r.get('model_version', 'rule-based-v0.1')}")

    if heat_risk:
        r = heat_risk.get("overall_risk", {})
        lines.append(f"Heat Risk: {r.get('level', '?').upper()} ({r.get('value', '?')}/100) [PROTOTYPE ESTIMATE]")

    lines.append("DISCLAIMER: Risk scores are prototype estimates — not official government warnings.")
    return "\n".join(lines)
