"""
CLIMAGUARD Weather Service — Backend
Fetches and stores weather data from Open-Meteo.
Modular adapter architecture supports future IMD, NASA and other sources.
"""
import logging
from datetime import datetime
from typing import Optional, Dict, Any

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type

from app.core.config import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Open-Meteo adapter
# ---------------------------------------------------------------------------

OPEN_METEO_CURRENT_VARS = [
    "temperature_2m",
    "apparent_temperature",
    "relative_humidity_2m",
    "wind_speed_10m",
    "wind_direction_10m",
    "precipitation",
    "rain",
    "weather_code",
    "surface_pressure",
    "cloud_cover",
    "visibility",
    "is_day",
    "uv_index",
    "dew_point_2m",
]

OPEN_METEO_HOURLY_VARS = [
    "temperature_2m",
    "precipitation",
    "precipitation_probability",
    "weather_code",
    "wind_speed_10m",
]

OPEN_METEO_DAILY_VARS = [
    "temperature_2m_max",
    "temperature_2m_min",
    "precipitation_sum",
    "precipitation_probability_max",
    "weather_code",
    "sunrise",
    "sunset",
]


class WeatherFetchError(Exception):
    """Raised when weather data cannot be retrieved."""
    def __init__(self, message: str, source: str, http_status: Optional[int] = None):
        super().__init__(message)
        self.source = source
        self.http_status = http_status


@retry(
    retry=retry_if_exception_type(httpx.RequestError),
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=30),
    reraise=True,
)
async def fetch_open_meteo(lat: float, lng: float) -> Dict[str, Any]:
    """
    Fetch current weather + forecast from Open-Meteo.
    Retries up to 3 times with exponential backoff on network errors.
    """
    params = {
        "latitude": lat,
        "longitude": lng,
        "current": ",".join(OPEN_METEO_CURRENT_VARS),
        "hourly": ",".join(OPEN_METEO_HOURLY_VARS),
        "daily": ",".join(OPEN_METEO_DAILY_VARS),
        "timezone": "Asia/Kolkata",
        "forecast_days": 7,
        "past_days": 1,
    }

    fetched_at = datetime.utcnow().isoformat()

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(
                f"{settings.OPEN_METEO_BASE_URL}/forecast",
                params=params,
            )
            response.raise_for_status()
            data = response.json()

            return {
                "source": "open-meteo",
                "fetched_at": fetched_at,
                "is_available": True,
                "data": data,
            }

    except httpx.HTTPStatusError as e:
        logger.error(f"Open-Meteo HTTP error: {e.response.status_code} — {e.response.text[:200]}")
        raise WeatherFetchError(
            f"Open-Meteo returned HTTP {e.response.status_code}",
            source="open-meteo",
            http_status=e.response.status_code,
        )
    except httpx.RequestError as e:
        logger.error(f"Open-Meteo request error: {e}")
        raise WeatherFetchError(
            f"Network error fetching Open-Meteo: {e}",
            source="open-meteo",
        )


def parse_open_meteo_observation(raw: Dict[str, Any]) -> Dict[str, Any]:
    """
    Parse the raw Open-Meteo response into a normalised observation dict.
    Returns None values for missing fields rather than raising.
    """
    current = raw.get("data", {}).get("current", {})
    daily = raw.get("data", {}).get("daily", {})

    return {
        "source": "open-meteo",
        "temperature_c": current.get("temperature_2m"),
        "feels_like_c": current.get("apparent_temperature"),
        "humidity_pct": current.get("relative_humidity_2m"),
        "wind_speed_kmh": current.get("wind_speed_10m"),
        "wind_direction_deg": current.get("wind_direction_10m"),
        "precipitation_mm_1h": current.get("precipitation"),
        "precipitation_mm_24h": None,  # derive from hourly if needed
        "weather_code": current.get("weather_code"),
        "pressure_hpa": current.get("surface_pressure"),
        "uv_index": current.get("uv_index"),
        "visibility_km": (current.get("visibility") or 0) / 1000,
        "cloud_cover_pct": current.get("cloud_cover"),
        "dew_point_c": current.get("dew_point_2m"),
        "sunrise": (daily.get("sunrise") or [None])[0],
        "sunset": (daily.get("sunset") or [None])[0],
        "observed_at": current.get("time"),
        "fetched_at": raw.get("fetched_at"),
        "is_stale": False,
    }


# ---------------------------------------------------------------------------
# Future adapter stubs
# ---------------------------------------------------------------------------

class IMDAdapter:
    """
    Placeholder for IMD (India Meteorological Department) integration.
    IMD requires explicit API access and authorisation.
    """
    async def fetch(self, lat: float, lng: float) -> Dict[str, Any]:
        raise NotImplementedError(
            "IMD integration requires authorisation. "
            "Configure IMD_API_URL and IMD_API_KEY in settings."
        )


class NASAEarthdataAdapter:
    """
    Placeholder for NASA Earthdata integration (MODIS, Landsat, SRTM).
    Requires NASA Earthdata account registration.
    """
    async def fetch_lst(self, lat: float, lng: float) -> Dict[str, Any]:
        raise NotImplementedError(
            "NASA Earthdata requires account registration at "
            "https://urs.earthdata.nasa.gov — configure NASA_EARTHDATA_USERNAME "
            "and NASA_EARTHDATA_PASSWORD in settings."
        )
