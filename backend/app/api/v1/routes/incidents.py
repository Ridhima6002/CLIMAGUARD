"""
/api/v1/incidents — Incident submission and tracking
"""
import secrets
import string
from datetime import datetime
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_db
from app.models.base import Incident, IncidentAuditEntry

router = APIRouter(prefix="/incidents", tags=["incidents"])

REFERENCE_ALPHABET = string.ascii_uppercase + string.digits


def generate_reference_code() -> str:
    """
    Generate a secure reference code for citizen incident tracking.
    Not sequential — prevents enumeration attacks.
    Format: XXXXXXXX (8 random chars from uppercase alphanumeric)
    """
    return "".join(secrets.choice(REFERENCE_ALPHABET) for _ in range(8))


class IncidentSubmitRequest(BaseModel):
    category: str = Field(..., description="Incident category")
    description: str = Field(..., min_length=20, max_length=1000)
    landmark: Optional[str] = Field(None, max_length=200)
    lat: Optional[float] = None
    lng: Optional[float] = None
    affected_people_count: Optional[int] = Field(None, ge=0, le=10000)
    contact_name: Optional[str] = Field(None, max_length=100)
    contact_phone: Optional[str] = Field(None, max_length=50)
    is_anonymous: bool = True
    location_consent: bool = False
    data_consent: bool = Field(..., description="Must be true to submit")
    is_simulation: bool = False

    model_config = {"str_strip_whitespace": True}


VALID_CATEGORIES = {
    "flooding", "waterlogging", "road_blockage", "fallen_tree",
    "medical_emergency", "extreme_heat", "infrastructure_damage", "other",
}


@router.post("/")
async def submit_incident(
    payload: IncidentSubmitRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Submit a new incident report.
    No authentication required for citizens.
    Returns a secure reference code for tracking.
    
    Critical: location data is only used if location_consent is True.
    """
    if not payload.data_consent:
        raise HTTPException(status_code=422, detail="Data consent is required to submit a report.")

    if payload.category not in VALID_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"Invalid category: {payload.category}")

    # Only use location if consent given
    lat = payload.lat if payload.location_consent else None
    lng = payload.lng if payload.location_consent else None

    # Generate secure reference
    # Retry if collision (extremely unlikely with 8 chars from 36-char alphabet)
    for _ in range(5):
        ref = generate_reference_code()
        existing = await db.execute(select(Incident).where(Incident.reference_code == ref))
        if not existing.scalar_one_or_none():
            break
    else:
        raise HTTPException(status_code=500, detail="Could not generate unique reference. Please retry.")

    incident = Incident(
        reference_code=ref,
        category=payload.category,
        title=f"{payload.category.replace('_', ' ').title()} — {payload.landmark or 'Location unspecified'}",
        description=payload.description,
        status="submitted",
        lat=lat,
        lng=lng,
        landmark=payload.landmark,
        affected_people_count=payload.affected_people_count,
        is_anonymous=payload.is_anonymous,
        contact_name=None if payload.is_anonymous else payload.contact_name,
        contact_phone=None if payload.is_anonymous else payload.contact_phone,
        is_simulation=payload.is_simulation,
    )

    db.add(incident)
    await db.flush()

    audit = IncidentAuditEntry(
        incident_id=incident.id,
        action="Incident submitted",
        actor_role="citizen",
        to_status="submitted",
        note="Submitted via citizen portal" + (" (SIMULATION)" if payload.is_simulation else ""),
    )
    db.add(audit)

    return {
        "success": True,
        "reference_code": ref,
        "incident_id": incident.id,
        "status": "submitted",
        "is_simulation": payload.is_simulation,
        "message": (
            "Your incident has been received and will be reviewed. "
            + ("This is a simulation incident. " if payload.is_simulation else "")
            + f"Use reference code {ref} to track your report."
        ),
    }


@router.get("/track/{reference_code}")
async def track_incident(
    reference_code: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Track an incident by its secure reference code.
    Returns limited status information — does not expose personal details.
    """
    # Sanitise input
    clean_ref = reference_code.upper().replace("CG-", "").strip()
    if len(clean_ref) != 8 or not all(c in REFERENCE_ALPHABET for c in clean_ref):
        raise HTTPException(status_code=404, detail="Reference not found.")

    result = await db.execute(
        select(Incident).where(Incident.reference_code == clean_ref)
    )
    incident = result.scalar_one_or_none()

    if not incident:
        raise HTTPException(
            status_code=404,
            detail="Reference not found. Please check your code and try again.",
        )

    return {
        "reference_code": clean_ref,
        "category": incident.category,
        "status": incident.status,
        "submitted_at": incident.created_at.isoformat(),
        "updated_at": incident.updated_at.isoformat(),
        "is_simulation": incident.is_simulation,
        # Do NOT return personal contact information or precise coordinates
    }
