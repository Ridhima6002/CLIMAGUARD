"""
Tests for CLIMAGUARD risk engine.
Run with: pytest tests/backend/test_risk_engine.py -v
"""
import pytest
import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'backend'))

from app.services.risk_engine import (
    compute_rainfall_score,
    compute_temperature_score,
    compute_humidity_score,
    compute_heat_index,
    compute_flood_risk,
    compute_heat_risk,
    get_risk_level,
    PROTOTYPE_MODEL_DISCLAIMER,
)


# ---------------------------------------------------------------------------
# Risk level thresholds
# ---------------------------------------------------------------------------
class TestGetRiskLevel:
    def test_zero_is_low(self):
        assert get_risk_level(0) == "low"

    def test_30_is_low(self):
        assert get_risk_level(30) == "low"

    def test_31_is_moderate(self):
        assert get_risk_level(31) == "moderate"

    def test_60_is_moderate(self):
        assert get_risk_level(60) == "moderate"

    def test_61_is_high(self):
        assert get_risk_level(61) == "high"

    def test_80_is_high(self):
        assert get_risk_level(80) == "high"

    def test_81_is_critical(self):
        assert get_risk_level(81) == "critical"

    def test_100_is_critical(self):
        assert get_risk_level(100) == "critical"

    def test_clamped_below_zero(self):
        # Out-of-range values should still produce valid levels
        assert get_risk_level(-10) == "low"

    def test_clamped_above_100(self):
        assert get_risk_level(150) == "critical"


# ---------------------------------------------------------------------------
# Rainfall score
# ---------------------------------------------------------------------------
class TestRainfallScore:
    def test_zero_rain_zero_score(self):
        score = compute_rainfall_score(0, 0)
        assert score == pytest.approx(0.0)

    def test_no_rain_returns_zero(self):
        score = compute_rainfall_score(None, None)
        assert score == pytest.approx(0.0)

    def test_extreme_1h_rain_caps_at_100(self):
        # 35mm/h should give hourly_score = 100
        score = compute_rainfall_score(35, 0)
        assert score == pytest.approx(70.0, abs=1)  # 0.7 * 100 + 0.3 * 0

    def test_extreme_24h_rain_caps_at_100(self):
        score = compute_rainfall_score(0, 150)
        assert score == pytest.approx(30.0, abs=1)  # 0.7 * 0 + 0.3 * 100

    def test_score_bounded_0_to_100(self):
        score = compute_rainfall_score(1000, 1000)
        assert 0 <= score <= 100

    def test_proportional_increase(self):
        low = compute_rainfall_score(5, 0)
        high = compute_rainfall_score(20, 0)
        assert high > low


# ---------------------------------------------------------------------------
# Temperature score
# ---------------------------------------------------------------------------
class TestTemperatureScore:
    def test_25c_is_zero(self):
        assert compute_temperature_score(25) == pytest.approx(0.0)

    def test_below_25c_is_zero(self):
        assert compute_temperature_score(20) == pytest.approx(0.0)

    def test_48c_is_100(self):
        assert compute_temperature_score(48) == pytest.approx(100.0)

    def test_above_48c_is_100(self):
        assert compute_temperature_score(55) == pytest.approx(100.0)

    def test_increases_with_temperature(self):
        assert compute_temperature_score(35) > compute_temperature_score(30)

    def test_midpoint_is_proportional(self):
        # 36.5°C is midway between 25 and 48
        score = compute_temperature_score(36.5)
        assert 45 < score < 55


# ---------------------------------------------------------------------------
# Humidity score
# ---------------------------------------------------------------------------
class TestHumidityScore:
    def test_zero_temp_factor_returns_zero(self):
        # At 25°C, temp_factor = 0, humidity score = 0
        assert compute_humidity_score(100, 25) == pytest.approx(0.0)

    def test_high_temp_amplifies_humidity(self):
        low = compute_humidity_score(50, 30)
        high = compute_humidity_score(50, 45)
        assert high > low

    def test_capped_at_100(self):
        score = compute_humidity_score(100, 55)
        assert score <= 100.0


# ---------------------------------------------------------------------------
# Heat index
# ---------------------------------------------------------------------------
class TestHeatIndex:
    def test_below_27c_returns_none(self):
        assert compute_heat_index(25, 90) is None

    def test_below_40_humidity_returns_none(self):
        assert compute_heat_index(35, 30) is None

    def test_valid_case(self):
        hi = compute_heat_index(35, 70)
        assert hi is not None
        assert hi > 35  # feels hotter than air temp

    def test_increases_with_temperature(self):
        hi_30 = compute_heat_index(30, 70)
        hi_40 = compute_heat_index(40, 70)
        assert hi_40 > hi_30

    def test_increases_with_humidity(self):
        hi_50 = compute_heat_index(35, 50)
        hi_90 = compute_heat_index(35, 90)
        assert hi_90 > hi_50


# ---------------------------------------------------------------------------
# Flood risk integration
# ---------------------------------------------------------------------------
class TestFloodRisk:
    def test_returns_valid_structure(self):
        result = compute_flood_risk("test", "Test", precipitation_mm_1h=5, precipitation_mm_24h=20)
        assert "overall_risk" in result
        assert "rainfall_score" in result
        assert "vulnerability_score" in result
        assert "data_note" in result

    def test_risk_score_in_valid_range(self):
        result = compute_flood_risk("test", "Test", precipitation_mm_1h=10, precipitation_mm_24h=50)
        assert 0 <= result["overall_risk"]["value"] <= 100

    def test_zero_rain_gives_low_risk(self):
        result = compute_flood_risk("test", "Test", precipitation_mm_1h=0, precipitation_mm_24h=0)
        assert result["overall_risk"]["level"] == "low"

    def test_extreme_rain_gives_high_risk(self):
        result = compute_flood_risk("test", "Test", precipitation_mm_1h=50, precipitation_mm_24h=200)
        # With extreme rainfall, should be high or critical
        assert result["overall_risk"]["level"] in ("high", "critical")

    def test_prototype_disclaimer_present(self):
        result = compute_flood_risk("test", "Test")
        assert PROTOTYPE_MODEL_DISCLAIMER in result["overall_risk"]["explanation"]

    def test_not_validated(self):
        result = compute_flood_risk("test", "Test")
        assert result["overall_risk"]["is_validated"] is False

    def test_simulation_flag_propagates(self):
        result = compute_flood_risk("test", "Test", is_simulation=True)
        assert result["is_simulation"] is True


# ---------------------------------------------------------------------------
# Heat risk integration
# ---------------------------------------------------------------------------
class TestHeatRisk:
    def test_returns_valid_structure(self):
        result = compute_heat_risk("test", "Test", temperature_c=35, humidity_pct=70)
        assert "overall_risk" in result
        assert "temperature_score" in result
        assert "humidity_score" in result
        assert "lst_disclaimer" in result

    def test_risk_score_in_valid_range(self):
        result = compute_heat_risk("test", "Test", temperature_c=38, humidity_pct=80)
        assert 0 <= result["overall_risk"]["value"] <= 100

    def test_mild_temp_gives_low_risk(self):
        result = compute_heat_risk("test", "Test", temperature_c=24, humidity_pct=50)
        assert result["overall_risk"]["level"] == "low"

    def test_extreme_heat_gives_high_risk(self):
        result = compute_heat_risk("test", "Test", temperature_c=45, humidity_pct=85)
        assert result["overall_risk"]["level"] in ("high", "critical")

    def test_lst_disclaimer_always_present(self):
        result = compute_heat_risk("test", "Test", temperature_c=30)
        assert len(result["lst_disclaimer"]) > 0

    def test_lst_disclaimer_when_lst_provided(self):
        result = compute_heat_risk("test", "Test", temperature_c=30, lst_c=55)
        # Disclaimer should explicitly warn about LST vs air temp
        assert "NOT" in result["lst_disclaimer"] or "not" in result["lst_disclaimer"]

    def test_simulation_flag_propagates(self):
        result = compute_heat_risk("test", "Test", temperature_c=30, is_simulation=True)
        assert result["is_simulation"] is True
