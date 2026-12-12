"""
/api/v1/analytics — Research and analytics endpoints

Returns historical risk data, model metadata, and data source health.
Requires researcher or admin role for most endpoints.
Public endpoint: data source health status.
"""
from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, func

from app.core.database import get_db
from app.core.security import require_role
from app.models.base import (
    RiskAssessment, WeatherObservation, DataSource,
    IngestionLog, ModelVersion, Incident, Alert
)

router = APIRouter(prefix="/analytics", tags=["analytics"])

require_researcher_or_admin = require_role("admin", "researcher")


# ---------------------------------------------------------------------------
# Public — data source health panel
# ---------------------------------------------------------------------------
@router.get("/sources/health")
async def data_source_health(db: AsyncSession = Depends(get_db)):
    """Public endpoint: current health status of all data sources."""
    result = await db.execute(select(DataSource).where(DataSource.is_enabled == True))
    sources = result.scalars().all()

    health = []
    for src in sources:
        # Get last ingestion log
        log_result = await db.execute(
            select(IngestionLog)
            .where(IngestionLog.source_id == src.id)
            .order_by(desc(IngestionLog.started_at))
            .limit(1)
        )
        last_log = log_result.scalar_one_or_none()

        is_stale = False
        if last_log and last_log.started_at:
            age_minutes = (datetime.utcnow() - last_log.started_at).total_seconds() / 60
            is_stale = age_minutes > src.freshness_threshold_minutes

        health.append({
            "id": src.id,
            "name": src.name,
            "category": src.category,
            "is_enabled": src.is_enabled,
            "requires_auth": src.requires_auth,
            "update_frequency_minutes": src.update_frequency_minutes,
            "is_available": last_log is not None and last_log.status == "success" if last_log else None,
            "last_fetch": last_log.started_at.isoformat() if last_log and last_log.started_at else None,
            "last_status": last_log.status if last_log else "never_fetched",
            "is_stale": is_stale,
            "notes": src.notes,
        })

    return {"sources": health, "checked_at": datetime.utcnow().isoformat()}


# ---------------------------------------------------------------------------
# Authenticated — model versions
# ---------------------------------------------------------------------------
@router.get("/models")
async def list_model_versions(
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_researcher_or_admin),
):
    result = await db.execute(select(ModelVersion).order_by(desc(ModelVersion.created_at)))
    models = result.scalars().all()
    return {
        "models": [
            {
                "id": m.id,
                "model_name": m.model_name,
                "version": m.version,
                "hazard_type": m.hazard_type,
                "model_type": m.model_type,
                "is_validated": m.is_validated,
                "is_active": m.is_active,
                "performance_metrics": m.performance_metrics,
                "notes": m.notes,
                "created_at": m.created_at.isoformat(),
            }
            for m in models
        ],
        "disclaimer": (
            "Model performance metrics are only reported when actual validation has been performed. "
            "Prototype models without validation data report None for all metrics."
        ),
    }


# ---------------------------------------------------------------------------
# Authenticated — historical risk assessments
# ---------------------------------------------------------------------------
@router.get("/risk/history")
async def risk_history(
    location_id: str = Query(default="mumbai-city"),
    hazard_type: Optional[str] = Query(None),
    days: int = Query(default=7, ge=1, le=90),
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_researcher_or_admin),
):
    since = datetime.utcnow() - timedelta(days=days)
    conditions = [
        RiskAssessment.location_id == location_id,
        RiskAssessment.computed_at >= since,
        RiskAssessment.is_simulation == False,
    ]
    if hazard_type:
        conditions.append(RiskAssessment.hazard_type == hazard_type)

    result = await db.execute(
        select(RiskAssessment)
        .where(*conditions)
        .order_by(desc(RiskAssessment.computed_at))
        .limit(500)
    )
    assessments = result.scalars().all()
    return {
        "location_id": location_id,
        "days": days,
        "count": len(assessments),
        "assessments": [
            {
                "id": a.id,
                "hazard_type": a.hazard_type,
                "score": a.score,
                "level": a.level,
                "model_version": a.model_version,
                "is_validated": a.is_validated,
                "computed_at": a.computed_at.isoformat(),
            }
            for a in assessments
        ],
    }


# ---------------------------------------------------------------------------
# Authenticated — incident summary statistics
# ---------------------------------------------------------------------------
@router.get("/incidents/summary")
async def incident_summary(
    days: int = Query(default=30, ge=1, le=365),
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_researcher_or_admin),
):
    since = datetime.utcnow() - timedelta(days=days)

    # Count by status
    status_q = await db.execute(
        select(Incident.status, func.count(Incident.id))
        .where(Incident.created_at >= since, Incident.is_simulation == False)
        .group_by(Incident.status)
    )

    # Count by category
    cat_q = await db.execute(
        select(Incident.category, func.count(Incident.id))
        .where(Incident.created_at >= since, Incident.is_simulation == False)
        .group_by(Incident.category)
    )

    return {
        "period_days": days,
        "by_status": dict(status_q.all()),
        "by_category": dict(cat_q.all()),
    }


# ---------------------------------------------------------------------------
# Authenticated — alert summary statistics
# ---------------------------------------------------------------------------
@router.get("/alerts/summary")
async def alert_summary(
    days: int = Query(default=30),
    db: AsyncSession = Depends(get_db),
    actor: dict = Depends(require_researcher_or_admin),
):
    since = datetime.utcnow() - timedelta(days=days)
    sev_q = await db.execute(
        select(Alert.severity, func.count(Alert.id))
        .where(Alert.created_at >= since, Alert.is_simulation == False)
        .group_by(Alert.severity)
    )
    return {
        "period_days": days,
        "by_severity": dict(sev_q.all()),
    }
