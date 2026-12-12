"""
/api/v1/facilities — Essential facility directory
Shelters, hospitals, cooling centres, water points, etc.

IMPORTANT: All records are sample/demonstration data unless explicitly
marked as verified with a verification timestamp. Never represent
sample data as confirmed operational infrastructure.
"""
from datetime import datetime
from typing import Optional, List
from fastapi import APIRouter, HTTPException, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func
from math import radians, cos, sin, asin, sqrt

from app.core.database import get_db
from app.core.security import require_admin
from app.models.base import Facility

router = APIRouter(prefix="/facilities", tags=["facilities"])

VALID_TYPES = {
    "shelter", "hospital", "medical_centre", "relief_centre",
    "cooling_centre", "water_point", "food_distribution",
}
VALID_STATUSES = {"open", "closed", "unknown"}


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in km between two lat/lng points."""
    R = 6371.0
    phi1, phi2 = radians(lat1), radians(lat2)
    dphi = radians(lat2 - lat1)
    dlambda = radians(lon2 - lon1)
    a = sin(dphi / 2) ** 2 + cos(phi1) * cos(phi2) * sin(dlambda / 2) ** 2
    return 2 * R * asin(sqrt(a))


def _serialize(f: Facility) -> dict:
    return {
        "id": f.id,
        "name": f.name,
        "type": f.facility_type,
        "coordinates": {"lat": f.lat, "lng": f.lng},
        "address": f.address,
        "ward_id": f.ward_id,
        "services": f.services or [],
        "operating_status": f.operating_status,
        "capacity": f.capacity,
        "current_occupancy": f.current_occupancy,
        "is_accessible": f.is_accessible,
        "contact_phone": f.contact_phone,
        "operating_hours": f.operating_hours,
        "last_verified": f.last_verified.isoformat() if f.last_verified else None,
        "verification_status": f.verification_status,
        "verification_note": f.verification_note,
        "created_at": f.created_at.isoformat(),
        "updated_at": f.updated_at.isoformat(),
        # Disclaimer always included
        "data_disclaimer": (
            "Facility information is for reference only. "
            "Always confirm current status with the facility directly before travelling."
            if f.verification_status != "verified"
            else "This facility record has been verified. Confirm current status before relying on it."
        ),
    }


# ---------------------------------------------------------------------------
# Public read endpoints
# ---------------------------------------------------------------------------
@router.get("/")
async def list_facilities(
    facility_type: Optional[str] = Query(None),
    operating_status: Optional[str] = Query(None),
    lat: Optional[float] = Query(None, description="Your latitude for proximity sort"),
    lng: Optional[float] = Query(None, description="Your longitude for proximity sort"),
    radius_km: Optional[float] = Query(None, ge=0.1, le=50.0, description="Filter by radius in km"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    """
    List facilities. Optionally filter by type, status, and proximity.
    Returns a data disclaimer on each record.
    """
    conditions = []
    if facility_type:
        if facility_type not in VALID_TYPES:
            raise HTTPException(status_code=422, detail=f"Unknown facility type: {facility_type}")
        conditions.append(Facility.facility_type == facility_type)
    if operating_status:
        if operating_status not in VALID_STATUSES:
            raise HTTPException(status_code=422, detail=f"Unknown status: {operating_status}")
        conditions.append(Facility.operating_status == operating_status)

    query = select(Facility)
    if conditions:
        query = query.where(and_(*conditions))
    query = query.limit(limit).offset(offset)

    result = await db.execute(query)
    facilities = result.scalars().all()

    # Sort by proximity if lat/lng provided
    serialized = [_serialize(f) for f in facilities]
    if lat is not None and lng is not None:
        for item in serialized:
            c = item["coordinates"]
            item["_distance_km"] = round(_haversine_km(lat, lng, c["lat"], c["lng"]), 2)
        serialized.sort(key=lambda x: x.get("_distance_km", 9999))
        # Apply radius filter
        if radius_km:
            serialized = [x for x in serialized if x.get("_distance_km", 9999) <= radius_km]

    return {
        "facilities": serialized,
        "count": len(serialized),
        "sample_data_warning": (
            "Facility records are sample/demonstration data. "
            "They are NOT verified operational information. "
            "Always confirm with local authorities."
        ),
    }


@router.get("/{facility_id}")
async def get_facility(facility_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Facility).where(Facility.id == facility_id))
    facility = result.scalar_one_or_none()
    if not facility:
        raise HTTPException(status_code=404, detail="Facility not found.")
    return _serialize(facility)


# ---------------------------------------------------------------------------
# Admin — manage facilities
# ---------------------------------------------------------------------------
class CreateFacilityRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=300)
    facility_type: str
    lat: float = Field(..., ge=-90, le=90)
    lng: float = Field(..., ge=-180, le=180)
    address: Optional[str] = None
    ward_id: Optional[str] = None
    services: List[str] = Field(default_factory=list)
    operating_status: str = "unknown"
    capacity: Optional[int] = Field(None, ge=0)
    is_accessible: bool = False
    contact_phone: Optional[str] = None
    operating_hours: Optional[str] = None
    verification_status: str = "sample_data"
    verification_note: Optional[str] = None

    model_config = {"str_strip_whitespace": True}


@router.post("/", status_code=201)
async def create_facility(
    payload: CreateFacilityRequest,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_admin),
):
    if payload.facility_type not in VALID_TYPES:
        raise HTTPException(status_code=422, detail=f"Unknown facility type: {payload.facility_type}")

    facility = Facility(
        name=payload.name,
        facility_type=payload.facility_type,
        lat=payload.lat,
        lng=payload.lng,
        address=payload.address,
        ward_id=payload.ward_id,
        services=payload.services,
        operating_status=payload.operating_status,
        capacity=payload.capacity,
        is_accessible=payload.is_accessible,
        contact_phone=payload.contact_phone,
        operating_hours=payload.operating_hours,
        verification_status=payload.verification_status,
        verification_note=payload.verification_note or "Sample data — not verified operational information",
    )
    db.add(facility)
    await db.flush()
    return _serialize(facility)


@router.patch("/{facility_id}/status")
async def update_facility_status(
    facility_id: str,
    operating_status: str,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_admin),
):
    if operating_status not in VALID_STATUSES:
        raise HTTPException(status_code=422, detail=f"Invalid status: {operating_status}")

    result = await db.execute(select(Facility).where(Facility.id == facility_id))
    facility = result.scalar_one_or_none()
    if not facility:
        raise HTTPException(status_code=404, detail="Facility not found.")

    facility.operating_status = operating_status
    facility.updated_at = datetime.utcnow()
    return _serialize(facility)
