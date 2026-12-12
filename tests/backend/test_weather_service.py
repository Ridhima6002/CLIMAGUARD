"""
Tests for the weather service and Open-Meteo parsing.
Run with: pytest tests/backend/test_weather_service.py -v

Network tests are skipped in CI — only parsing logic is tested here.
"""
import pytest
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'backend'))

from app.services.weather_service import parse_open_meteo_observation


SAMPLE_OPEN_METEO_RESPONSE = {
    "fetched_at": "2026-12-12T10:00:00",
    "data": {
        "current": {
            "time": "2026-12-12T10:00",
            "temperature_2m": 29.5,
            "apparent_temperature": 32.1,
            "relative_humidity_2m": 78,
            "wind_speed_10m": 14.2,
            "wind_direction_10m": 220,
            "precipitation": 2.4,
            "rain": 2.4,
            "weather_code": 61,
            "surface_pressure": 1008.5,
            "cloud_cover": 85,
            "visibility": 8000,
            "is_day": 1,
            "uv_index": 3.0,
            "dew_point_2m": 25.1,
        },
        "daily": {
            "sunrise": ["2026-12-12T07:03"],
            "sunset": ["2026-12-12T18:12"],
        },
    },
}


class TestParseOpenMeteoObservation:
    def test_temperature_parsed(self):
        obs = parse_open_meteo_observation(SAMPLE_OPEN_METEO_RESPONSE)
        assert obs["temperature_c"] == pytest.approx(29.5)

    def test_feels_like_parsed(self):
        obs = parse_open_meteo_observation(SAMPLE_OPEN_METEO_RESPONSE)
        assert obs["feels_like_c"] == pytest.approx(32.1)

    def test_humidity_parsed(self):
        obs = parse_open_meteo_observation(SAMPLE_OPEN_METEO_RESPONSE)
        assert obs["humidity_pct"] == 78

    def test_precipitation_parsed(self):
        obs = parse_open_meteo_observation(SAMPLE_OPEN_METEO_RESPONSE)
        assert obs["precipitation_mm_1h"] == pytest.approx(2.4)

    def test_visibility_converted_to_km(self):
        obs = parse_open_meteo_observation(SAMPLE_OPEN_METEO_RESPONSE)
        # 8000m -> 8.0 km
        assert obs["visibility_km"] == pytest.approx(8.0)

    def test_source_is_open_meteo(self):
        obs = parse_open_meteo_observation(SAMPLE_OPEN_METEO_RESPONSE)
        assert obs["source"] == "open-meteo"

    def test_fetched_at_propagated(self):
        obs = parse_open_meteo_observation(SAMPLE_OPEN_METEO_RESPONSE)
        assert obs["fetched_at"] == "2026-12-12T10:00:00"

    def test_not_stale_on_fresh_parse(self):
        obs = parse_open_meteo_observation(SAMPLE_OPEN_METEO_RESPONSE)
        assert obs["is_stale"] is False

    def test_missing_current_returns_none_values(self):
        minimal = {"fetched_at": "2026-12-12T10:00:00", "data": {"current": {}, "daily": {}}}
        obs = parse_open_meteo_observation(minimal)
        assert obs["temperature_c"] is None
        assert obs["source"] == "open-meteo"
