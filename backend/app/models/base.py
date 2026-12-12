"""
CLIMAGUARD ORM Models
Full relational schema with timestamps, source provenance and audit logs.
"""
import uuid
from datetime import datetime
from sqlalchemy import (
    Column, String, Float, Integer, Boolean, DateTime, Text,
    ForeignKey, Enum, JSON, Index, UniqueConstraint
)
from sqlalchemy.orm import relationship
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from app.core.database import Base

# Use UUID as primary key type (string for SQLite compatibility)
def new_uuid() -> str:
    return str(uuid.uuid4())


class TimestampMixin:
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


# =============================================================================
# Users and Roles
# =============================================================================

class User(Base, TimestampMixin):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=new_uuid)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    display_name = Column(String(100), nullable=False)
    role = Column(Enum("citizen", "admin", "responder", "researcher", name="user_role"), nullable=False, default="citizen")
    is_active = Column(Boolean, default=True)
    last_login_at = Column(DateTime, nullable=True)

    assignments = relationship("Assignment", back_populates="responder", foreign_keys="Assignment.responder_id")
    audit_logs = relationship("AuditLog", back_populates="actor")


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token_hash = Column(String(255), unique=True, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    is_revoked = Column(Boolean, default=False)


# =============================================================================
# Geography
# =============================================================================

class City(Base, TimestampMixin):
    __tablename__ = "cities"

    id = Column(String(50), primary_key=True)
    name = Column(String(100), nullable=False)
    state = Column(String(100), nullable=False)
    country = Column(String(100), nullable=False, default="India")
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    timezone = Column(String(50), nullable=False, default="Asia/Kolkata")
    bbox_north = Column(Float)
    bbox_south = Column(Float)
    bbox_east = Column(Float)
    bbox_west = Column(Float)
    population = Column(Integer)
    is_active = Column(Boolean, default=True)


class Ward(Base, TimestampMixin):
    __tablename__ = "wards"

    id = Column(String(36), primary_key=True, default=new_uuid)
    city_id = Column(String(50), ForeignKey("cities.id"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    ward_number = Column(Integer)
    area_sq_km = Column(Float)
    population = Column(Integer)
    # GeoJSON geometry stored as text; use PostGIS geometry column in production
    geometry_geojson = Column(Text)


# =============================================================================
# Weather
# =============================================================================

class WeatherObservation(Base):
    __tablename__ = "weather_observations"

    id = Column(String(36), primary_key=True, default=new_uuid)
    city_id = Column(String(50), ForeignKey("cities.id"), nullable=False, index=True)
    source = Column(String(50), nullable=False)  # e.g. 'open-meteo'
    temperature_c = Column(Float)
    feels_like_c = Column(Float)
    humidity_pct = Column(Float)
    wind_speed_kmh = Column(Float)
    wind_direction_deg = Column(Float)
    precipitation_mm_1h = Column(Float)
    precipitation_mm_24h = Column(Float)
    weather_code = Column(Integer)
    pressure_hpa = Column(Float)
    uv_index = Column(Float)
    visibility_km = Column(Float)
    cloud_cover_pct = Column(Float)
    dew_point_c = Column(Float)
    observed_at = Column(DateTime, nullable=False, index=True)
    fetched_at = Column(DateTime, nullable=False)
    is_stale = Column(Boolean, default=False)

    __table_args__ = (
        Index("ix_weather_obs_city_observed", "city_id", "observed_at"),
    )


class WeatherForecast(Base):
    __tablename__ = "weather_forecasts"

    id = Column(String(36), primary_key=True, default=new_uuid)
    city_id = Column(String(50), ForeignKey("cities.id"), nullable=False)
    source = Column(String(50), nullable=False)
    forecast_time = Column(DateTime, nullable=False)
    fetched_at = Column(DateTime, nullable=False)
    temperature_c = Column(Float)
    precipitation_mm = Column(Float)
    precipitation_probability = Column(Float)
    weather_code = Column(Integer)
    wind_speed_kmh = Column(Float)


# =============================================================================
# Risk Assessments
# =============================================================================

class RiskAssessment(Base):
    __tablename__ = "risk_assessments"

    id = Column(String(36), primary_key=True, default=new_uuid)
    location_id = Column(String(100), nullable=False, index=True)
    location_name = Column(String(200))
    hazard_type = Column(Enum("flood", "heat", name="hazard_type"), nullable=False)
    score = Column(Float, nullable=False)  # 0-100
    level = Column(Enum("low", "moderate", "high", "critical", name="risk_level"), nullable=False)
    model_version = Column(String(50), nullable=False)
    is_validated = Column(Boolean, default=False)
    confidence = Column(Float)
    inputs = Column(JSON)
    explanation = Column(Text)
    computed_at = Column(DateTime, nullable=False, index=True)
    is_simulation = Column(Boolean, default=False)
    simulation_id = Column(String(36), nullable=True)

    __table_args__ = (
        Index("ix_risk_location_time", "location_id", "computed_at"),
    )


# =============================================================================
# Alerts
# =============================================================================

class Alert(Base, TimestampMixin):
    __tablename__ = "alerts"

    id = Column(String(36), primary_key=True, default=new_uuid)
    title = Column(String(500), nullable=False)
    message = Column(Text, nullable=False)
    hazard_type = Column(Enum("flood", "heat", "storm", "other", name="alert_hazard"), nullable=False)
    severity = Column(Enum("info", "advisory", "watch", "warning", "emergency", name="alert_severity"), nullable=False)
    status = Column(Enum("draft", "reviewed", "approved", "published", "expired", "cancelled", name="alert_status"), nullable=False, default="draft")
    source = Column(Enum("official_government", "platform_advisory", "community_report", "simulation", name="alert_source"), nullable=False)
    affected_area_ids = Column(JSON)  # list of location/ward IDs
    affected_area_names = Column(JSON)  # human-readable area names
    issued_at = Column(DateTime)
    expires_at = Column(DateTime)
    cancelled_at = Column(DateTime)
    issued_by_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    approved_by_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    is_simulation = Column(Boolean, default=False, nullable=False)
    source_disclaimer = Column(Text, nullable=False)
    supporting_data = Column(JSON)


class NotificationDeliveryLog(Base):
    __tablename__ = "notification_delivery_logs"

    id = Column(String(36), primary_key=True, default=new_uuid)
    alert_id = Column(String(36), ForeignKey("alerts.id"), nullable=False)
    channel = Column(String(50), nullable=False)  # inapp, sms, email, whatsapp
    recipient = Column(String(255))
    status = Column(Enum("pending", "sent", "delivered", "failed", name="delivery_status"), nullable=False)
    sent_at = Column(DateTime)
    provider_response = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)


# =============================================================================
# Facilities
# =============================================================================

class Facility(Base, TimestampMixin):
    __tablename__ = "facilities"

    id = Column(String(36), primary_key=True, default=new_uuid)
    name = Column(String(300), nullable=False)
    facility_type = Column(Enum(
        "shelter", "hospital", "medical_centre", "relief_centre",
        "cooling_centre", "water_point", "food_distribution",
        name="facility_type"
    ), nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    address = Column(Text)
    ward_id = Column(String(36), ForeignKey("wards.id"), nullable=True)
    services = Column(JSON)
    operating_status = Column(Enum("open", "closed", "unknown", name="facility_status"), default="unknown")
    capacity = Column(Integer)
    current_occupancy = Column(Integer)
    is_accessible = Column(Boolean, default=False)
    contact_phone = Column(String(50))
    contact_email = Column(String(255))
    operating_hours = Column(String(500))
    last_verified = Column(DateTime)
    verification_status = Column(Enum("verified", "unverified", "sample_data", name="verification_status"), default="sample_data")
    verification_note = Column(Text, default="Sample data — not verified operational information")


# =============================================================================
# Incidents
# =============================================================================

class Incident(Base, TimestampMixin):
    __tablename__ = "incidents"

    id = Column(String(36), primary_key=True, default=new_uuid)
    # Secure reference code for citizen tracking — not sequential
    reference_code = Column(String(20), unique=True, nullable=False, index=True)
    category = Column(Enum(
        "flooding", "waterlogging", "road_blockage", "fallen_tree",
        "medical_emergency", "extreme_heat", "infrastructure_damage", "other",
        name="incident_category"
    ), nullable=False)
    title = Column(String(500))
    description = Column(Text, nullable=False)
    status = Column(Enum(
        "submitted", "acknowledged", "under_review", "assigned", "accepted",
        "in_progress", "resolved", "rejected", "cancelled", "escalated",
        name="incident_status"
    ), nullable=False, default="submitted")
    lat = Column(Float)
    lng = Column(Float)
    landmark = Column(String(500))
    ward_id = Column(String(36), ForeignKey("wards.id"), nullable=True)
    affected_people_count = Column(Integer)
    is_anonymous = Column(Boolean, default=True)
    contact_name = Column(String(100))
    contact_phone = Column(String(50))
    has_photos = Column(Boolean, default=False)
    resolved_at = Column(DateTime)
    is_simulation = Column(Boolean, default=False, nullable=False)
    simulation_id = Column(String(36), nullable=True)

    assignments = relationship("Assignment", back_populates="incident")
    evidence = relationship("IncidentEvidence", back_populates="incident")
    audit_entries = relationship("IncidentAuditEntry", back_populates="incident", order_by="IncidentAuditEntry.timestamp")

    __table_args__ = (
        Index("ix_incident_status_created", "status", "created_at"),
    )


class IncidentEvidence(Base):
    __tablename__ = "incident_evidence"

    id = Column(String(36), primary_key=True, default=new_uuid)
    incident_id = Column(String(36), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False)
    file_key = Column(String(500), nullable=False)  # S3 object key
    file_type = Column(String(50))
    uploaded_at = Column(DateTime, default=datetime.utcnow)

    incident = relationship("Incident", back_populates="evidence")


class IncidentAuditEntry(Base):
    __tablename__ = "incident_audit_entries"

    id = Column(String(36), primary_key=True, default=new_uuid)
    incident_id = Column(String(36), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)
    action = Column(String(200), nullable=False)
    actor_role = Column(String(50))
    actor_id = Column(String(36), nullable=True)
    note = Column(Text)
    from_status = Column(String(50))
    to_status = Column(String(50))

    incident = relationship("Incident", back_populates="audit_entries")


# =============================================================================
# Assignments
# =============================================================================

class Assignment(Base, TimestampMixin):
    __tablename__ = "assignments"

    id = Column(String(36), primary_key=True, default=new_uuid)
    incident_id = Column(String(36), ForeignKey("incidents.id"), nullable=False, index=True)
    responder_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    status = Column(Enum(
        "pending", "accepted", "declined", "in_progress", "completed", "cancelled",
        name="assignment_status"
    ), nullable=False, default="pending")
    assigned_at = Column(DateTime, default=datetime.utcnow)
    accepted_at = Column(DateTime)
    completed_at = Column(DateTime)
    notes = Column(JSON)
    is_simulation = Column(Boolean, default=False)

    incident = relationship("Incident", back_populates="assignments")
    responder = relationship("User", back_populates="assignments", foreign_keys=[responder_id])


# =============================================================================
# Simulation
# =============================================================================

class SimulationScenario(Base, TimestampMixin):
    __tablename__ = "simulation_scenarios"

    id = Column(String(36), primary_key=True, default=new_uuid)
    name = Column(String(200), nullable=False)
    hazard_type = Column(String(50), nullable=False)
    severity = Column(String(20), nullable=False)
    rainfall_intensity_mm_h = Column(Float)
    rainfall_duration_hours = Column(Float)
    temperature_c = Column(Float)
    humidity_pct = Column(Float)
    affected_area_ids = Column(JSON)
    duration_minutes = Column(Integer)
    created_by_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    status = Column(String(20), default="idle")
    started_at = Column(DateTime)
    ended_at = Column(DateTime)


class SimulationEvent(Base):
    __tablename__ = "simulation_events"

    id = Column(String(36), primary_key=True, default=new_uuid)
    scenario_id = Column(String(36), ForeignKey("simulation_scenarios.id"), nullable=False)
    event_type = Column(String(100), nullable=False)
    event_data = Column(JSON)
    timestamp = Column(DateTime, default=datetime.utcnow)


# =============================================================================
# Data sources and ingestion logs
# =============================================================================

class DataSource(Base, TimestampMixin):
    __tablename__ = "data_sources"

    id = Column(String(50), primary_key=True)
    name = Column(String(100), nullable=False)
    category = Column(String(50), nullable=False)
    base_url = Column(String(500))
    is_enabled = Column(Boolean, default=True)
    requires_auth = Column(Boolean, default=False)
    update_frequency_minutes = Column(Integer)
    freshness_threshold_minutes = Column(Integer, default=15)
    notes = Column(Text)


class IngestionLog(Base):
    __tablename__ = "ingestion_logs"

    id = Column(String(36), primary_key=True, default=new_uuid)
    source_id = Column(String(50), ForeignKey("data_sources.id"), nullable=False)
    started_at = Column(DateTime, default=datetime.utcnow)
    finished_at = Column(DateTime)
    status = Column(Enum("success", "partial", "failed", name="ingestion_status"), nullable=False)
    records_fetched = Column(Integer, default=0)
    error_message = Column(Text)


# =============================================================================
# Audit logs
# =============================================================================

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True, default=new_uuid)
    actor_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    action = Column(String(200), nullable=False)
    resource_type = Column(String(100))
    resource_id = Column(String(36))
    details = Column(JSON)
    ip_address = Column(String(45))
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    actor = relationship("User", back_populates="audit_logs")


# =============================================================================
# Model versions (for ML tracking)
# =============================================================================

class ModelVersion(Base, TimestampMixin):
    __tablename__ = "model_versions"

    id = Column(String(36), primary_key=True, default=new_uuid)
    model_name = Column(String(100), nullable=False)
    version = Column(String(50), nullable=False)
    hazard_type = Column(String(20))
    model_type = Column(String(100))  # e.g. "rule-based", "random-forest"
    is_validated = Column(Boolean, default=False)
    is_active = Column(Boolean, default=False)
    training_dataset = Column(Text)
    performance_metrics = Column(JSON)
    notes = Column(Text)
    file_path = Column(String(500))

    __table_args__ = (
        UniqueConstraint("model_name", "version", name="uq_model_version"),
    )
