"""
CLIMAGUARD Risk Engine — Backend
Prototype rule-based flood and heat risk assessment.

IMPORTANT DISCLAIMER:
These calculations are prototype-level estimates using a configurable rule-based model.
They are NOT validated scientific predictions and NOT official government warnings.
See PROTOTYPE_MODEL_DISCLAIMER below.
"""
import logging
from datetime import datetime
from dataclasses import dataclass
from typing import Optional, Dict, Any

logger = logging.getLogger(__name__)

PROTOTYPE_MODEL_DISCLAIMER = (
    "Risk scores are prototype-level estimates using a configurable rule-based model. "
    "These are not validated scientific predictions or official government warnings. "
    "Do not use for emergency decision-making without expert review."
)

MODEL_VERSION = "rule-based-v0.1"

# ---------------------------------------------------------------------------
# Risk level thresholds
# ---------------------------------------------------------------------------
RISK_THRESHOLDS = {
    "low": (0, 30),
    "moderate": (31, 60),
    "high": (61, 80),
    "critical": (81, 100),
}

FLOOD_WEIGHTS = {"rainfall": 0.6, "vulnerability": 0.4}
HEAT_WEIGHTS = {"temperature": 0.7, "humidity": 0.3}


@dataclass
class RiskScore:
    value: float
    level: str
    label: str
    confidence: float
    is_validated: bool
    model_version: str
    computed_at: str
    inputs: Dict[str, Any]
    explanation: str


def get_risk_level(score: float) -> str:
    score = max(0, min(100, score))
    if score <= 30:
        return "low"
    if score <= 60:
        return "moderate"
    if score <= 80:
        return "high"
    return "critical"


def compute_rainfall_score(mm_1h: Optional[float], mm_24h: Optional[float]) -> float:
    """
    0–100 score based on rainfall intensity.
    Reference: IMD rainfall categories (illustrative, not official).
    """
    mm_1h = mm_1h or 0.0
    mm_24h = mm_24h or 0.0
    hourly_score = min(100.0, (mm_1h / 35.0) * 100)
    daily_score = min(100.0, (mm_24h / 150.0) * 100)
    return hourly_score * 0.7 + daily_score * 0.3


def compute_vulnerability_score(
    elevation_m: Optional[float] = None,
    impervious_pct: Optional[float] = None,
    historical_frequency: Optional[float] = None,
) -> tuple[float, str]:
    """
    0–100 score based on physical vulnerability.
    Returns (score, note).
    """
    if all(v is None for v in [elevation_m, impervious_pct, historical_frequency]):
        return 40.0, (
            "Vulnerability score is a default moderate estimate. "
            "Geospatial inputs (elevation, drainage, land use) not yet loaded."
        )

    scores = []
    if elevation_m is not None:
        scores.append(max(0, min(100, 100 - elevation_m * 2)))
    if impervious_pct is not None:
        scores.append(min(100, impervious_pct))
    if historical_frequency is not None:
        scores.append(min(100, historical_frequency * 100))

    return sum(scores) / len(scores), "Computed from available geospatial inputs."


def compute_temperature_score(temp_c: float) -> float:
    """0–100 score. 25°C = 0, 48°C = 100."""
    if temp_c <= 25:
        return 0.0
    if temp_c >= 48:
        return 100.0
    return ((temp_c - 25) / (48 - 25)) * 100


def compute_humidity_score(humidity_pct: float, temp_c: float) -> float:
    """Higher humidity at high temperatures = higher stress."""
    temp_factor = max(0.0, (temp_c - 25) / 20.0)
    return min(100.0, humidity_pct * temp_factor)


def compute_heat_index(temp_c: float, humidity_pct: float) -> Optional[float]:
    """Steadman/NWS heat index approximation. Valid for ≥27°C, ≥40% RH."""
    if temp_c < 27 or humidity_pct < 40:
        return None
    T, R = temp_c, humidity_pct
    hi = (
        -8.78469475556
        + 1.61139411 * T
        + 2.33854883889 * R
        - 0.14611605 * T * R
        - 0.012308094 * T * T
        - 0.0164248277778 * R * R
        + 0.002211732 * T * T * R
        + 0.00072546 * T * R * R
        - 0.000003582 * T * T * R * R
    )
    return round(hi, 1)


def _build_risk_score(value: float, inputs: Dict[str, Any]) -> RiskScore:
    clamped = max(0.0, min(100.0, value))
    level = get_risk_level(clamped)
    return RiskScore(
        value=round(clamped, 1),
        level=level,
        label=f"{level.title()} Risk",
        confidence=0.5,
        is_validated=False,
        model_version=MODEL_VERSION,
        computed_at=datetime.utcnow().isoformat(),
        inputs=inputs,
        explanation=PROTOTYPE_MODEL_DISCLAIMER,
    )


def compute_flood_risk(
    location_id: str,
    location_name: str,
    temperature_c: Optional[float] = None,
    precipitation_mm_1h: Optional[float] = None,
    precipitation_mm_24h: Optional[float] = None,
    forecast_rainfall_mm: float = 0.0,
    elevation_m: Optional[float] = None,
    impervious_pct: Optional[float] = None,
    historical_frequency: Optional[float] = None,
    is_simulation: bool = False,
) -> Dict[str, Any]:
    rainfall_score = compute_rainfall_score(precipitation_mm_1h, precipitation_mm_24h)
    vuln_score, vuln_note = compute_vulnerability_score(elevation_m, impervious_pct, historical_frequency)

    overall_value = (
        FLOOD_WEIGHTS["rainfall"] * rainfall_score
        + FLOOD_WEIGHTS["vulnerability"] * vuln_score
    )

    overall_risk = _build_risk_score(
        overall_value,
        {
            "rainfall_score": round(rainfall_score, 1),
            "vulnerability_score": round(vuln_score, 1),
            "rainfall_weight": FLOOD_WEIGHTS["rainfall"],
            "vulnerability_weight": FLOOD_WEIGHTS["vulnerability"],
            "formula": f"({FLOOD_WEIGHTS['rainfall']} × RainfallScore) + ({FLOOD_WEIGHTS['vulnerability']} × VulnerabilityScore)",
        },
    )

    return {
        "location_id": location_id,
        "location_name": location_name,
        "overall_risk": overall_risk.__dict__,
        "rainfall_score": round(rainfall_score, 1),
        "vulnerability_score": round(vuln_score, 1),
        "rainfall_mm_1h": precipitation_mm_1h,
        "rainfall_mm_24h": precipitation_mm_24h,
        "forecast_rainfall_mm": forecast_rainfall_mm,
        "elevation_m": elevation_m,
        "impervious_surface_pct": impervious_pct,
        "is_current_condition": True,
        "is_forecast": False,
        "is_simulation": is_simulation,
        "data_note": (
            f"{vuln_note} "
            "This is a prototype estimate using live rainfall + placeholder vulnerability data. "
            "Street-level flooding cannot be detected from weather data alone."
        ),
    }


def compute_heat_risk(
    location_id: str,
    location_name: str,
    temperature_c: float,
    feels_like_c: Optional[float] = None,
    humidity_pct: Optional[float] = None,
    lst_c: Optional[float] = None,
    ndvi: Optional[float] = None,
    built_up_density_pct: Optional[float] = None,
    is_simulation: bool = False,
) -> Dict[str, Any]:
    humidity_pct = humidity_pct or 0.0
    temp_score = compute_temperature_score(temperature_c)
    hum_score = compute_humidity_score(humidity_pct, temperature_c)

    overall_value = (
        HEAT_WEIGHTS["temperature"] * temp_score
        + HEAT_WEIGHTS["humidity"] * hum_score
    )

    overall_risk = _build_risk_score(
        overall_value,
        {
            "temperature_score": round(temp_score, 1),
            "humidity_score": round(hum_score, 1),
            "temperature_weight": HEAT_WEIGHTS["temperature"],
            "humidity_weight": HEAT_WEIGHTS["humidity"],
            "formula": f"({HEAT_WEIGHTS['temperature']} × TempScore) + ({HEAT_WEIGHTS['humidity']} × HumidityScore)",
        },
    )

    heat_index = compute_heat_index(temperature_c, humidity_pct)

    lst_disclaimer = (
        "Land Surface Temperature (LST) is a satellite-derived surface measurement. "
        "It is NOT the same as near-surface air temperature and may be significantly higher, "
        "especially over urban surfaces in direct sunlight."
        if lst_c is not None
        else "Land Surface Temperature data not available for this location."
    )

    return {
        "location_id": location_id,
        "location_name": location_name,
        "overall_risk": overall_risk.__dict__,
        "temperature_score": round(temp_score, 1),
        "humidity_score": round(hum_score, 1),
        "temperature_c": temperature_c,
        "feels_like_c": feels_like_c,
        "humidity_pct": humidity_pct,
        "heat_index_c": heat_index,
        "land_surface_temperature_c": lst_c,
        "ndvi": ndvi,
        "built_up_density_pct": built_up_density_pct,
        "is_simulation": is_simulation,
        "data_note": PROTOTYPE_MODEL_DISCLAIMER,
        "lst_disclaimer": lst_disclaimer,
    }
