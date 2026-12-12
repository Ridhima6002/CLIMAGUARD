"""
/api/v1/incidents/admin — Incident management for authorities
(extends the citizen incidents router)

This module handles:
  - Authority dashboard view of all incidents
  - Status transitions by administrators
  - Assignment creation
  - Audit log access
"""
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, and_, func
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import require_admin, require_responder_or_admin
from app.models.base import Incident, IncidentAuditEntry, Assignment, User

router = APIRouter(prefix="/incidents", tags=["incidents-admin"])

# Valid admin-initiated status transitions
ADMIN_TRANSITIONS = {
    "submitted": ["acknowledged", "under_review", "rejected"],
    "acknowledged": ["under_review", "rejected"],
    "under_review": ["assigned", "rejected", "escalated"],
    "assigned": ["under_review"],       # can re-review if responder declines
    "accepted": ["escalated"],
    "in_progress": ["escalated"],
    "escalated": ["under_review"],
    "rejected": [],
    "resolved": [],
    "cancelled": [],
}

# CRITICAL: 'accepted' and 'in_progress' statuses are ONLY set by the
# assigned RESPONDER — not by admin. Admin can assign, but the responder
# must explicitly accept for the incident to show as attended.


def _serialize_incident(inc: Incident, include_audit: bool = False) -> dict:
    base = {
        "id": inc.id,
        "reference_code": inc.reference_code,
        "category": inc.category,
        "title": inc.title,
        "description": inc.description,
        "status": inc.status,
        "landmark": inc.landmark,
        "ward_id": inc.ward_id,
        "affected_people_count": inc.affected_people_count,
        "has_photos": inc.has_photos,
        "is_simulation": inc.is_simulation,
        "created_at": inc.created_at.isoformat(),
        "updated_at": inc.updated_at.isoformat(),
        "resolved_at": inc.resolved_at.isoformat() if inc.resolved_at else None,
        # Location only if present — coordinates were only stored with consent
        "coordinates": {"lat": inc.lat, "lng": inc.lng} if inc.lat and inc.lng else None,
    }
    if include_audit and inc.audit_entries:
        base["audit_log"] = [
            {
                "timestamp": e.timestamp.isoformat(),
                "action": e.action,
                "actor_role": e.actor_role,
                "note": e.note,
                "from_status": e.from_status,
                "to_status": e.to_status,
            }
            for e in inc.audit_entries
        ]
    return base


# ---------------------------------------------------------------------------
# Admin — list all incidents
# ---------------------------------------------------------------------------
@router.get("/admin/list")
async def list_incidents_admin(
    status: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    is_simulation: Optional[bool] = Query(None, description="Filter simulation incidents"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_admin),
):
    conditions = []
    if status:
        conditions.append(Incident.status == status)
    if category:
        conditions.append(Incident.category == category)
    if is_simulation is not None:
        conditions.append(Incident.is_simulation == is_simulation)
    else:
        # Default: exclude simulations from admin main view
        conditions.append(Incident.is_simulation == False)

    query = select(Incident).options(selectinload(Incident.audit_entries))
    if conditions:
        query = query.where(and_(*conditions))
    query = query.order_by(desc(Incident.created_at)).limit(limit).offset(offset)

    result = await db.execute(query)
    incidents = result.scalars().all()

    # Counts by status
    counts_q = await db.execute(
        select(Incident.status, func.count(Incident.id))
        .where(Incident.is_simulation == False)
        .group_by(Incident.status)
    )
    status_counts = dict(counts_q.all())

    return {
        "incidents": [_serialize_incident(i) for i in incidents],
        "count": len(incidents),
        "status_counts": status_counts,
    }


@router.get("/admin/{incident_id}")
async def get_incident_admin(
    incident_id: str,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_admin),
):
    result = await db.execute(
        select(Incident)
        .options(selectinload(Incident.audit_entries), selectinload(Incident.assignments))
        .where(Incident.id == incident_id)
    )
    inc = result.scalar_one_or_none()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")

    data = _serialize_incident(inc, include_audit=True)

    # Include assignment info (without exposing responder personal data)
    if inc.assignments:
        data["assignments"] = [
            {
                "id": a.id,
                "responder_id": a.responder_id,
                "status": a.status,
                "assigned_at": a.assigned_at.isoformat(),
                "accepted_at": a.accepted_at.isoformat() if a.accepted_at else None,
                "completed_at": a.completed_at.isoformat() if a.completed_at else None,
            }
            for a in inc.assignments
        ]

    return data


# ---------------------------------------------------------------------------
# Admin — update incident status
# ---------------------------------------------------------------------------
class UpdateIncidentStatusRequest(BaseModel):
    new_status: str
    note: Optional[str] = Field(None, max_length=500)


@router.patch("/admin/{incident_id}/status")
async def update_incident_status(
    incident_id: str,
    payload: UpdateIncidentStatusRequest,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_admin),
):
    result = await db.execute(select(Incident).where(Incident.id == incident_id))
    inc = result.scalar_one_or_none()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")

    allowed = ADMIN_TRANSITIONS.get(inc.status, [])
    if payload.new_status not in allowed:
        raise HTTPException(
            status_code=422,
            detail=f"Cannot transition from '{inc.status}' to '{payload.new_status}' as admin. "
                   f"Allowed: {allowed}. "
                   f"Note: 'accepted' and 'in_progress' are set only by the assigned responder.",
        )

    old_status = inc.status
    inc.status = payload.new_status
    inc.updated_at = datetime.utcnow()

    if payload.new_status == "resolved":
        inc.resolved_at = datetime.utcnow()

    db.add(IncidentAuditEntry(
        incident_id=inc.id,
        action=f"Status updated to {payload.new_status}",
        actor_role="admin",
        actor_id=actor["sub"],
        from_status=old_status,
        to_status=payload.new_status,
        note=payload.note,
    ))

    return _serialize_incident(inc)


# ---------------------------------------------------------------------------
# Admin — assign responder to incident
# ---------------------------------------------------------------------------
class AssignResponderRequest(BaseModel):
    responder_id: str = Field(..., min_length=1)
    note: Optional[str] = Field(None, max_length=500)


@router.post("/admin/{incident_id}/assign")
async def assign_responder(
    incident_id: str,
    payload: AssignResponderRequest,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_admin),
):
    """
    Assign a responder to an incident.
    The incident status moves to 'assigned', NOT 'accepted'.
    The responder must explicitly accept via the responder portal
    before the incident shows as actively attended.
    """
    result = await db.execute(select(Incident).where(Incident.id == incident_id))
    inc = result.scalar_one_or_none()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")

    if inc.status not in ["under_review", "acknowledged", "submitted"]:
        raise HTTPException(
            status_code=422,
            detail=f"Can only assign responders to incidents in review. Current status: {inc.status}",
        )

    # Verify responder exists and has responder role
    resp_result = await db.execute(select(User).where(User.id == payload.responder_id))
    responder = resp_result.scalar_one_or_none()
    if not responder:
        raise HTTPException(status_code=404, detail="Responder not found.")
    if responder.role != "responder":
        raise HTTPException(
            status_code=422,
            detail=f"User {payload.responder_id} does not have the 'responder' role.",
        )

    assignment = Assignment(
        incident_id=inc.id,
        responder_id=payload.responder_id,
        status="pending",   # explicitly pending — responder has not yet accepted
        is_simulation=inc.is_simulation,
    )
    db.add(assignment)

    # Incident transitions to 'assigned' — NOT 'accepted'
    old_status = inc.status
    inc.status = "assigned"
    inc.updated_at = datetime.utcnow()

    db.add(IncidentAuditEntry(
        incident_id=inc.id,
        action=f"Responder assigned (pending acceptance)",
        actor_role="admin",
        actor_id=actor["sub"],
        from_status=old_status,
        to_status="assigned",
        note=f"Assigned to responder {payload.responder_id}. Awaiting responder acceptance. {payload.note or ''}".strip(),
    ))

    await db.flush()

    return {
        "incident_id": inc.id,
        "assignment_id": assignment.id,
        "incident_status": inc.status,
        "assignment_status": assignment.status,
        "message": (
            "Responder assigned. The incident is now in 'assigned' status. "
            "It will show as 'accepted' only after the responder explicitly accepts the assignment."
        ),
    }
