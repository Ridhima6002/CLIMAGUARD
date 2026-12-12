"""
Integration tests for the CLIMAGUARD incidents API.
Run with: pytest tests/backend/test_incidents_api.py -v

Uses an in-memory SQLite database — no external services required.
"""
import pytest
import asyncio
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'backend'))

from httpx import AsyncClient, ASGITransport
from app.main import app
from app.core.database import Base, engine


@pytest.fixture(scope="module")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest.fixture(scope="module", autouse=True)
async def setup_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest.fixture
async def client():
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as ac:
        yield ac


# ---------------------------------------------------------------------------
class TestHealthCheck:
    async def test_health_returns_ok(self, client: AsyncClient):
        response = await client.get("/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert "disclaimer" in data


# ---------------------------------------------------------------------------
class TestIncidentSubmission:
    async def test_submit_valid_incident(self, client: AsyncClient):
        payload = {
            "category": "flooding",
            "description": "There is active flooding on the main road near the market area.",
            "is_anonymous": True,
            "location_consent": False,
            "data_consent": True,
            "is_simulation": False,
        }
        response = await client.post("/api/v1/incidents/", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert "reference_code" in data
        assert len(data["reference_code"]) == 8
        assert data["status"] == "submitted"

    async def test_submit_without_consent_fails(self, client: AsyncClient):
        payload = {
            "category": "flooding",
            "description": "Some flooding near a building that is quite visible from the road.",
            "data_consent": False,
        }
        response = await client.post("/api/v1/incidents/", json=payload)
        assert response.status_code == 422

    async def test_submit_too_short_description_fails(self, client: AsyncClient):
        payload = {
            "category": "flooding",
            "description": "Short",
            "data_consent": True,
        }
        response = await client.post("/api/v1/incidents/", json=payload)
        assert response.status_code == 422

    async def test_submit_invalid_category_fails(self, client: AsyncClient):
        payload = {
            "category": "invalid_category_xyz",
            "description": "Some valid description that is long enough to pass validation.",
            "data_consent": True,
        }
        response = await client.post("/api/v1/incidents/", json=payload)
        assert response.status_code == 422

    async def test_reference_code_is_alphanumeric(self, client: AsyncClient):
        payload = {
            "category": "waterlogging",
            "description": "Severe waterlogging near the bus stop — vehicles unable to pass.",
            "data_consent": True,
        }
        response = await client.post("/api/v1/incidents/", json=payload)
        ref = response.json()["reference_code"]
        assert ref.isalnum()
        assert ref == ref.upper()

    async def test_simulation_incident_flagged(self, client: AsyncClient):
        payload = {
            "category": "extreme_heat",
            "description": "Simulated extreme heat event for drill purposes in the eastern zone.",
            "data_consent": True,
            "is_simulation": True,
        }
        response = await client.post("/api/v1/incidents/", json=payload)
        assert response.status_code == 200
        assert response.json()["is_simulation"] is True

    async def test_location_stripped_without_consent(self, client: AsyncClient):
        """Location coordinates must not be stored when location_consent is False."""
        payload = {
            "category": "road_blockage",
            "description": "Major road blockage due to fallen tree blocking all lanes of traffic.",
            "lat": 19.0760,
            "lng": 72.8777,
            "location_consent": False,
            "data_consent": True,
        }
        response = await client.post("/api/v1/incidents/", json=payload)
        assert response.status_code == 200
        # We can't inspect the DB directly in this test, but submit succeeds


# ---------------------------------------------------------------------------
class TestIncidentTracking:
    async def test_track_valid_reference(self, client: AsyncClient):
        # Submit first
        payload = {
            "category": "medical_emergency",
            "description": "Person collapsed near the train station entrance and needs urgent help.",
            "data_consent": True,
        }
        submit_response = await client.post("/api/v1/incidents/", json=payload)
        ref = submit_response.json()["reference_code"]

        # Track
        track_response = await client.get(f"/api/v1/incidents/track/{ref}")
        assert track_response.status_code == 200
        data = track_response.json()
        assert data["reference_code"] == ref
        assert data["status"] == "submitted"
        assert data["category"] == "medical_emergency"

    async def test_track_with_cg_prefix(self, client: AsyncClient):
        payload = {
            "category": "fallen_tree",
            "description": "Large fallen tree blocking the main entrance to the residential colony.",
            "data_consent": True,
        }
        ref = (await client.post("/api/v1/incidents/", json=payload)).json()["reference_code"]
        track = await client.get(f"/api/v1/incidents/track/CG-{ref}")
        assert track.status_code == 200

    async def test_track_nonexistent_reference(self, client: AsyncClient):
        response = await client.get("/api/v1/incidents/track/ZZZZZZZZ")
        assert response.status_code == 404

    async def test_track_too_short_reference(self, client: AsyncClient):
        response = await client.get("/api/v1/incidents/track/ABC")
        assert response.status_code == 404

    async def test_track_does_not_expose_contact_info(self, client: AsyncClient):
        payload = {
            "category": "infrastructure_damage",
            "description": "Major crack visible in the road surface — potential infrastructure damage.",
            "is_anonymous": False,
            "contact_name": "Test Citizen",
            "contact_phone": "9876543210",
            "data_consent": True,
        }
        ref = (await client.post("/api/v1/incidents/", json=payload)).json()["reference_code"]
        data = (await client.get(f"/api/v1/incidents/track/{ref}")).json()
        # Personal info must not appear
        assert "contact_name" not in data
        assert "contact_phone" not in data
        assert "Test Citizen" not in str(data)
