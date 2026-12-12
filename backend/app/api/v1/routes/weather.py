"""
/api/v1/weather — Weather data endpoints
"""
from fastapi import APIRouter, Query, HTTPException
from app.services.weather_service import fetch_open_meteo, parse_open_meteo_observation, WeatherFetchError
from app.services.risk_engine import compute_flood_risk, compute_heat_risk
from app.core.config import settings

router = APIRouter(prefix="/weather", tags=["weather"])


@router.get("/current")
async def get_current_weather(
    lat: float = Query(default=19.0760, description="Latitude"),
    lng: float = Query(default=72.8777, description="Longitude"),
):
    """
    Fetch current weather conditions from Open-Meteo.
    Returns the raw observation with source attribution and freshness metadata.
    
    Data source: Open-Meteo (https://open-meteo.com)
    This endpoint is not a substitute for official IMD or government forecasts.
    """
    try:
        raw = await fetch_open_meteo(lat, lng)
        observation = parse_open_meteo_observation(raw)
        return {
            "observation": observation,
            "source": "open-meteo",
            "fetched_at": raw["fetched_at"],
            "is_available": True,
            "data_note": (
                "Weather data from Open-Meteo. "
                "Not a substitute for official IMD or government forecasts."
            ),
        }
    except WeatherFetchError as e:
        raise HTTPException(
            status_code=503,
            detail={
                "error": str(e),
                "source": e.source,
                "message": (
                    "Weather data is currently unavailable. "
                    "Last known data may be shown by the frontend."
                ),
            },
        )


@router.get("/risk")
async def get_risk_assessment(
    lat: float = Query(default=19.0760),
    lng: float = Query(default=72.8777),
    location_id: str = Query(default="mumbai-city"),
    location_name: str = Query(default="Mumbai"),
):
    """
    Compute flood and heat risk assessments for a location.
    
    PROTOTYPE DISCLAIMER: These are rule-based estimates, not validated models.
    Not official government warnings.
    """
    try:
        raw = await fetch_open_meteo(lat, lng)
        obs = parse_open_meteo_observation(raw)
    except WeatherFetchError as e:
        raise HTTPException(
            status_code=503,
            detail={"error": str(e), "message": "Cannot compute risk without weather data."},
        )

    flood_risk = compute_flood_risk(
        location_id=location_id,
        location_name=location_name,
        precipitation_mm_1h=obs.get("precipitation_mm_1h"),
        precipitation_mm_24h=obs.get("precipitation_mm_24h"),
    )

    heat_risk = compute_heat_risk(
        location_id=location_id,
        location_name=location_name,
        temperature_c=obs.get("temperature_c") or 30.0,
        feels_like_c=obs.get("feels_like_c"),
        humidity_pct=obs.get("humidity_pct"),
    )

    return {
        "location_id": location_id,
        "location_name": location_name,
        "flood_risk": flood_risk,
        "heat_risk": heat_risk,
        "weather_fetched_at": raw["fetched_at"],
        "prototype_disclaimer": (
            "Risk assessments are prototype estimates using a configurable rule-based model. "
            "These are NOT validated scientific predictions or official government warnings."
        ),
    }
