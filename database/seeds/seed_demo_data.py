"""
CLIMAGUARD Demo Data Seed Script
Run with: python -m database.seeds.seed_demo_data

Creates:
  - 1 admin user
  - 2 responder users
  - 1 researcher user
  - Sample facility records (clearly marked as sample data)
  - Sample incident records

NOTE: All facility records are explicitly marked verification_status='sample_data'
and are NOT operational information.
"""
import asyncio
import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from app.core.config import settings
from app.core.security import hash_password
from app.models.base import User, City, Facility, DataSource, ModelVersion


SAMPLE_USERS = [
    {
        "email": "admin@climaguard.demo",
        "password": "AdminDemo2026!",
        "display_name": "Demo Administrator",
        "role": "admin",
    },
    {
        "email": "responder1@climaguard.demo",
        "password": "Responder2026!",
        "display_name": "Demo Responder (Andheri)",
        "role": "responder",
    },
    {
        "email": "responder2@climaguard.demo",
        "password": "Responder2026!",
        "display_name": "Demo Responder (Kurla)",
        "role": "responder",
    },
    {
        "email": "researcher@climaguard.demo",
        "password": "Research2026!",
        "display_name": "Demo Researcher",
        "role": "researcher",
    },
]

# Sample facility records — clearly marked as demonstration data
SAMPLE_FACILITIES = [
    {
        "name": "Dharavi Community Relief Centre (SAMPLE)",
        "facility_type": "relief_centre",
        "lat": 19.0404, "lng": 72.8537,
        "address": "Near Dharavi Main Road, Mumbai (sample record)",
        "services": ["food", "water", "first_aid"],
        "operating_status": "unknown",
        "is_accessible": True,
    },
    {
        "name": "Kurla Flood Shelter — BMC Ground (SAMPLE)",
        "facility_type": "shelter",
        "lat": 19.0726, "lng": 72.8795,
        "address": "Near Kurla Station, Mumbai (sample record)",
        "services": ["shelter", "food", "water"],
        "operating_status": "unknown",
        "capacity": 200,
        "is_accessible": True,
    },
    {
        "name": "Sion Hospital (SAMPLE)",
        "facility_type": "hospital",
        "lat": 19.0450, "lng": 72.8640,
        "address": "Dr Ambedkar Rd, Sion, Mumbai (sample record)",
        "services": ["emergency", "inpatient", "outpatient"],
        "operating_status": "unknown",
        "is_accessible": True,
    },
    {
        "name": "Andheri Cooling Centre — Municipal School (SAMPLE)",
        "facility_type": "cooling_centre",
        "lat": 19.1136, "lng": 72.8697,
        "address": "Near Andheri Station, Mumbai (sample record)",
        "services": ["cooling", "water"],
        "operating_status": "unknown",
        "is_accessible": False,
    },
    {
        "name": "Powai Drinking Water Point (SAMPLE)",
        "facility_type": "water_point",
        "lat": 19.1176, "lng": 72.9060,
        "address": "Powai Lake Road, Mumbai (sample record)",
        "services": ["drinking_water"],
        "operating_status": "unknown",
        "is_accessible": True,
    },
    {
        "name": "Hindmata Food Distribution Point (SAMPLE)",
        "facility_type": "food_distribution",
        "lat": 19.0218, "lng": 72.8347,
        "address": "Hindmata Junction, Parel, Mumbai (sample record)",
        "services": ["food", "water"],
        "operating_status": "unknown",
        "is_accessible": True,
    },
    {
        "name": "Colaba Medical Centre (SAMPLE)",
        "facility_type": "medical_centre",
        "lat": 18.9067, "lng": 72.8147,
        "address": "Colaba Causeway, Mumbai (sample record)",
        "services": ["first_aid", "general_medicine"],
        "operating_status": "unknown",
        "is_accessible": True,
    },
]


async def seed():
    engine = create_async_engine(settings.DATABASE_URL, echo=False)
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with factory() as session:
        print("Seeding demo users…")
        for u in SAMPLE_USERS:
            from sqlalchemy import select
            existing = await session.execute(select(User).where(User.email == u["email"]))
            if existing.scalar_one_or_none():
                print(f"  Skipping {u['email']} — already exists")
                continue
            session.add(User(
                email=u["email"],
                hashed_password=hash_password(u["password"]),
                display_name=u["display_name"],
                role=u["role"],
                is_active=True,
            ))
            print(f"  Created {u['role']}: {u['email']} / {u['password']}")

        print("Seeding sample facilities…")
        for f in SAMPLE_FACILITIES:
            facility = Facility(
                name=f["name"],
                facility_type=f["facility_type"],
                lat=f["lat"],
                lng=f["lng"],
                address=f.get("address"),
                services=f.get("services", []),
                operating_status=f.get("operating_status", "unknown"),
                capacity=f.get("capacity"),
                is_accessible=f.get("is_accessible", False),
                verification_status="sample_data",
                verification_note=(
                    "SAMPLE DATA — This record is for demonstration purposes only. "
                    "It is not verified operational information. Do not use in real emergencies."
                ),
            )
            session.add(facility)
            print(f"  Added facility: {f['name']}")

        print("Seeding city + data sources + model versions…")
        from sqlalchemy import select as _sel

        # City (Mumbai) — replace or insert
        existing_city = await session.execute(_sel(City).where(City.id == "mumbai"))
        if not existing_city.scalar_one_or_none():
            session.add(City(
                id="mumbai", name="Mumbai", state="Maharashtra", country="India",
                lat=19.0760, lng=72.8777, timezone="Asia/Kolkata",
                bbox_north=19.2706, bbox_south=18.8926, bbox_east=72.9797, bbox_west=72.7756,
                is_active=True,
            ))
            print("  Added city: Mumbai")

        DATA_SOURCES = [
            dict(id="open-meteo", name="Open-Meteo", category="weather",
                 base_url="https://api.open-meteo.com/v1", is_enabled=True, requires_auth=False,
                 update_frequency_minutes=15, freshness_threshold_minutes=15,
                 notes="Free public API — no key required. Primary weather source."),
            dict(id="imd", name="IMD (India Meteorological Dept)", category="weather",
                 base_url=None, is_enabled=False, requires_auth=True,
                 update_frequency_minutes=60, freshness_threshold_minutes=60,
                 notes="Requires authorisation from IMD. Configure IMD_API_KEY."),
            dict(id="nasa-earthdata", name="NASA Earthdata", category="satellite",
                 base_url=None, is_enabled=False, requires_auth=True,
                 update_frequency_minutes=1440, freshness_threshold_minutes=1440,
                 notes="Requires account at urs.earthdata.nasa.gov."),
            dict(id="nrsc-ndem", name="NRSC / NDEM", category="satellite",
                 base_url=None, is_enabled=False, requires_auth=True,
                 update_frequency_minutes=1440, freshness_threshold_minutes=1440,
                 notes="National Remote Sensing Centre — requires access."),
            dict(id="openstreetmap", name="OpenStreetMap / Overpass", category="geospatial",
                 base_url="https://overpass-api.de/api", is_enabled=True, requires_auth=False,
                 update_frequency_minutes=10080, freshness_threshold_minutes=10080,
                 notes="Public API — base mapping and facility locations."),
        ]
        for src in DATA_SOURCES:
            existing_src = await session.execute(_sel(DataSource).where(DataSource.id == src["id"]))
            if not existing_src.scalar_one_or_none():
                session.add(DataSource(**src))
                print(f"  Added data source: {src['name']}")

        MODEL_VERSIONS = [
            dict(model_name="flood-risk", version="rule-based-v0.1", hazard_type="flood",
                 model_type="rule-based", is_validated=False, is_active=True,
                 notes="Prototype model. Formula: (0.6 x RainfallScore) + (0.4 x VulnerabilityScore). Not scientifically validated."),
            dict(model_name="heat-risk", version="rule-based-v0.1", hazard_type="heat",
                 model_type="rule-based", is_validated=False, is_active=True,
                 notes="Prototype model. Formula: (0.7 x TempScore) + (0.3 x HumidityScore). Not scientifically validated."),
        ]
        for mv in MODEL_VERSIONS:
            existing_mv = await session.execute(
                _sel(ModelVersion).where(
                    ModelVersion.model_name == mv["model_name"],
                    ModelVersion.version == mv["version"],
                )
            )
            if not existing_mv.scalar_one_or_none():
                session.add(ModelVersion(**mv))
                print(f"  Added model version: {mv['model_name']} {mv['version']}")

        await session.commit()

        print("\nSeed complete.")
        print("\nDemo credentials:")
        for u in SAMPLE_USERS:
            print(f"  [{u['role']:10}] {u['email']}  /  {u['password']}")


if __name__ == "__main__":
    asyncio.run(seed())
