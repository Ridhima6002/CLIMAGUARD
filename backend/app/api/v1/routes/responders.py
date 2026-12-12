"""
/api/v1/responders — Responder portal and assignment management

CRITICAL workflow rule:
  An incident must NEVER show as actively attended until the assigned
  responder explicitly accepts the assignment via POST /assignments/{id}/accept.

  Admin assigning  → incident.status = 'assigned'   (assignment.status = 'pending')
  Responder accept → assignment.status = 'accepted', incident.status = 'accepted'
  Only then is the incident shown as attended to anyone.
"""
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select, and_, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import require_responder_or_admin, require_admin
from app.models.base import Assignment, Incident, IncidentAuditEntry, User

router = APIRouter(prefix="/responders", tags=["responders"])


def _serialize_assignment(a: Assignment, include_incident: bool = False) -> dict:
    base: dict = {
        "id": a.id,
        "incident_id": a.incident_id,
        "responder_id": a.responder_id,
        "status": a.status,
        "assigned_at": a.assigned_at.isoformat(),
        "accepted_at": a.accepted_at.isoformat() if a.accepted_at else None,
        "completed_at": a.completed_at.isoformat() if a.completed_at else None,
        "is_simulation": a.is_simulation,
        "notes": a.notes or [],
    }
    if include_incident and a.incident:
        inc = a.incident
        base["incident"] = {
            "id": inc.id,
            "reference_code": inc.reference_code,
            "category": inc.category,
            "title": inc.title,
            "status": inc.status,
            "landmark": inc.landmark,
            "coordinates": {"lat": inc.lat, "lng": inc.lng}
            if inc.lat and inc.lng else None,
        }
    return base


# ---------------------------------------------------------------------------
# Responder: view own assignments
# ---------------------------------------------------------------------------
@router.get("/my/assignments")
async def get_my_assignments(
    status: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_responder_or_admin),
):
    """View all assignments for the authenticated responder."""
    conditions = [Assignment.responder_id == actor["sub"]]
    if status:
        conditions.append(Assignment.status == status)

    result = await db.execute(
        select(Assignment)
        .options(selectinload(Assignment.incident))
        .where(and_(*conditions))
        .order_by(Assignment.assigned_at.desc())
    )
    assignments = result.scalars().all()

    return {
        "assignments": [_serialize_assignment(a, include_incident=True) for a in assignments],
        "count": len(assignments),
        "pending_acceptance": sum(1 for a in assignments if a.status == "pending"),
    }


# ---------------------------------------------------------------------------
# Responder: accept an assignment (ONLY action that marks incident as attended)
# ---------------------------------------------------------------------------
@router.post("/assignments/{assignment_id}/accept")
async def accept_assignment(
    assignment_id: str,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_responder_or_admin),
):
    """
    Explicitly accept an assignment.

    This is the ONLY action that moves an incident from 'assigned' to 'accepted'.
    Until this call is made, the incident does NOT show as actively attended.
    """
    result = await db.execute(
        select(Assignment)
        .options(selectinload(Assignment.incident))
        .where(Assignment.id == assignment_id)
    )
    assignment = result.scalar_one_or_none()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found.")

    if assignment.responder_id != actor["sub"]:
        raise HTTPException(status_code=403, detail="You can only accept your own assignments.")

    if assignment.status != "pending":
        raise HTTPException(
            status_code=422,
            detail=(
                f"This assignment is already '{assignment.status}'. "
                "Only pending assignments can be accepted."
            ),
        )

    assignment.status = "accepted"
    assignment.accepted_at = datetime.utcnow()

    # Advance the incident — ONLY now does it show as attended
    inc = assignment.incident
    if inc:
        old_status = inc.status
        inc.status = "accepted"
        inc.updated_at = datetime.utcnow()

        db.add(IncidentAuditEntry(
            incident_id=inc.id,
            action="Assignment accepted by responder",
            actor_role="responder",
            actor_id=actor["sub"],
            from_status=old_status,
            to_status="accepted",
            note=(
                "Responder has explicitly accepted this assignment. "
                "Incident is now actively attended."
            ),
        ))

    return {
        "assignment_id": assignment.id,
        "assignment_status": assignment.status,
        "incident_status": inc.status if inc else None,
        "accepted_at": assignment.accepted_at.isoformat(),
        "message": "Assignment accepted. The incident is now marked as accepted and actively attended.",
    }


# ---------------------------------------------------------------------------
# Responder: decline an assignment
# ---------------------------------------------------------------------------
@router.post("/assignments/{assignment_id}/decline")
async def decline_assignment(
    assignment_id: str,
    reason: Optional[str] = Query(None, max_length=500),
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_responder_or_admin),
):
    """Decline a pending assignment. The incident returns to 'under_review' for reassignment."""
    result = await db.execute(
        select(Assignment)
        .options(selectinload(Assignment.incident))
        .where(Assignment.id == assignment_id)
    )
    assignment = result.scalar_one_or_none()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found.")

    if assignment.responder_id != actor["sub"]:
        raise HTTPException(status_code=403, detail="You can only decline your own assignments.")

    if assignment.status != "pending":
        raise HTTPException(
            status_code=422,
            detail=f"Cannot decline an assignment in '{assignment.status}' status.",
        )

    assignment.status = "declined"

    inc = assignment.incident
    if inc and inc.status == "assigned":
        old_status = inc.status
        inc.status = "under_review"
        inc.updated_at = datetime.utcnow()

        db.add(IncidentAuditEntry(
            incident_id=inc.id,
            action="Assignment declined by responder — returned to review",
            actor_role="responder",
            actor_id=actor["sub"],
            from_status=old_status,
            to_status="under_review",
            note=f"Reason: {reason}" if reason else "No reason provided.",
        ))

    return {
        "assignment_id": assignment.id,
        "assignment_status": assignment.status,
        "incident_status": inc.status if inc else None,
        "message": "Assignment declined. The incident has been returned to under review for reassignment.",
    }


# ---------------------------------------------------------------------------
# Responder: post a progress update
# ---------------------------------------------------------------------------
class ProgressUpdateRequest(BaseModel):
    note: str = Field(..., min_length=5, max_length=1000)
    new_status: Optional[str] = Field(None, pattern="^(in_progress|completed)$")


@router.post("/assignments/{assignment_id}/update")
async def update_assignment_progress(
    assignment_id: str,
    payload: ProgressUpdateRequest,
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_responder_or_admin),
):
    """Post a progress note or mark the assignment as in_progress / completed."""
    result = await db.execute(
        select(Assignment)
        .options(selectinload(Assignment.incident))
        .where(Assignment.id == assignment_id)
    )
    assignment = result.scalar_one_or_none()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found.")

    if assignment.responder_id != actor["sub"]:
        raise HTTPException(status_code=403, detail="You can only update your own assignments.")

    if assignment.status not in ["accepted", "in_progress"]:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Can only update assignments in 'accepted' or 'in_progress' status. "
                f"Current: {assignment.status}"
            ),
        )

    # Append note to JSON array
    notes = list(assignment.notes or [])
    notes.append({
        "timestamp": datetime.utcnow().isoformat(),
        "note": payload.note,
        "responder_id": actor["sub"],
    })
    assignment.notes = notes

    inc = assignment.incident
    if payload.new_status:
        assignment.status = payload.new_status
        if payload.new_status == "completed":
            assignment.completed_at = datetime.utcnow()

        if inc:
            old_status = inc.status
            new_inc_status = "in_progress" if payload.new_status == "in_progress" else "resolved"
            inc.status = new_inc_status
            inc.updated_at = datetime.utcnow()
            if new_inc_status == "resolved":
                inc.resolved_at = datetime.utcnow()

            db.add(IncidentAuditEntry(
                incident_id=inc.id,
                action=f"Responder update: {payload.new_status}",
                actor_role="responder",
                actor_id=actor["sub"],
                from_status=old_status,
                to_status=new_inc_status,
                note=payload.note,
            ))

    return {
        "assignment_id": assignment.id,
        "assignment_status": assignment.status,
        "incident_status": inc.status if inc else None,
        "note_recorded": True,
    }


# ---------------------------------------------------------------------------
# Admin — list all responders with active assignment counts
# ---------------------------------------------------------------------------
@router.get("/admin/list")
async def list_responders(
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_admin),
):
    """List all verified responders and their current workload."""
    result = await db.execute(
        select(User).where(User.role == "responder", User.is_active == True)
    )
    responders = result.scalars().all()

    # Count active assignments per responder in a single query
    counts_q = await db.execute(
        select(
            Assignment.responder_id,
            func.count(Assignment.id).label("active_count"),
        )
        .where(Assignment.status.in_(["pending", "accepted", "in_progress"]))
        .group_by(Assignment.responder_id)
    )
    active_counts: dict[str, int] = {row.responder_id: row.active_count for row in counts_q}

    output = [
        {
            "id": r.id,
            "display_name": r.display_name,
            "is_active": r.is_active,
            "current_active_assignments": active_counts.get(r.id, 0),
        }
        for r in responders
    ]

    return {"responders": output, "count": len(output)}
