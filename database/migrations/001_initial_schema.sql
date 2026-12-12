-- =============================================================================
-- CLIMAGUARD Initial Database Schema
-- PostgreSQL 15+ with PostGIS extension
-- Run via Alembic in production. This file documents the intended schema.
-- =============================================================================

-- Enable PostGIS
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- Users and authentication
-- =============================================================================

CREATE TYPE user_role AS ENUM ('citizen', 'admin', 'responder', 'researcher');

CREATE TABLE users (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email       VARCHAR(255) UNIQUE NOT NULL,
    hashed_password VARCHAR(255) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    role        user_role NOT NULL DEFAULT 'citizen',
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX ix_users_email ON users(email);
CREATE INDEX ix_users_role ON users(role);

CREATE TABLE refresh_tokens (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  VARCHAR(255) UNIQUE NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_revoked  BOOLEAN NOT NULL DEFAULT FALSE
);

-- =============================================================================
-- Geography
-- =============================================================================

CREATE TABLE cities (
    id          VARCHAR(50) PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    state       VARCHAR(100) NOT NULL,
    country     VARCHAR(100) NOT NULL DEFAULT 'India',
    lat         DOUBLE PRECISION NOT NULL,
    lng         DOUBLE PRECISION NOT NULL,
    timezone    VARCHAR(50) NOT NULL DEFAULT 'Asia/Kolkata',
    bbox_north  DOUBLE PRECISION,
    bbox_south  DOUBLE PRECISION,
    bbox_east   DOUBLE PRECISION,
    bbox_west   DOUBLE PRECISION,
    population  INTEGER,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- PostGIS point for spatial queries
ALTER TABLE cities ADD COLUMN geom GEOMETRY(POINT, 4326);
UPDATE cities SET geom = ST_SetSRID(ST_MakePoint(lng, lat), 4326);
CREATE INDEX ix_cities_geom ON cities USING GIST(geom);

CREATE TABLE wards (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    city_id     VARCHAR(50) NOT NULL REFERENCES cities(id),
    name        VARCHAR(200) NOT NULL,
    ward_number INTEGER,
    area_sq_km  DOUBLE PRECISION,
    population  INTEGER,
    geom        GEOMETRY(MULTIPOLYGON, 4326),  -- ward boundary
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX ix_wards_city ON wards(city_id);
CREATE INDEX ix_wards_geom ON wards USING GIST(geom);

-- =============================================================================
-- Weather observations
-- =============================================================================

CREATE TABLE weather_observations (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    city_id                 VARCHAR(50) NOT NULL REFERENCES cities(id),
    source                  VARCHAR(50) NOT NULL,
    temperature_c           DOUBLE PRECISION,
    feels_like_c            DOUBLE PRECISION,
    humidity_pct            DOUBLE PRECISION,
    wind_speed_kmh          DOUBLE PRECISION,
    wind_direction_deg      DOUBLE PRECISION,
    precipitation_mm_1h     DOUBLE PRECISION,
    precipitation_mm_24h    DOUBLE PRECISION,
    weather_code            INTEGER,
    pressure_hpa            DOUBLE PRECISION,
    uv_index                DOUBLE PRECISION,
    visibility_km           DOUBLE PRECISION,
    cloud_cover_pct         DOUBLE PRECISION,
    dew_point_c             DOUBLE PRECISION,
    observed_at             TIMESTAMPTZ NOT NULL,
    fetched_at              TIMESTAMPTZ NOT NULL,
    is_stale                BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX ix_weather_obs_city_observed ON weather_observations(city_id, observed_at DESC);

-- =============================================================================
-- Risk assessments
-- =============================================================================

CREATE TYPE hazard_type AS ENUM ('flood', 'heat', 'storm', 'other');
CREATE TYPE risk_level AS ENUM ('low', 'moderate', 'high', 'critical');

CREATE TABLE risk_assessments (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    location_id     VARCHAR(100) NOT NULL,
    location_name   VARCHAR(200),
    hazard_type     hazard_type NOT NULL,
    score           DOUBLE PRECISION NOT NULL CHECK (score >= 0 AND score <= 100),
    level           risk_level NOT NULL,
    model_version   VARCHAR(50) NOT NULL,
    is_validated    BOOLEAN NOT NULL DEFAULT FALSE,
    confidence      DOUBLE PRECISION CHECK (confidence >= 0 AND confidence <= 1),
    inputs          JSONB,
    explanation     TEXT,
    computed_at     TIMESTAMPTZ NOT NULL,
    is_simulation   BOOLEAN NOT NULL DEFAULT FALSE,
    simulation_id   UUID
);

CREATE INDEX ix_risk_location_time ON risk_assessments(location_id, computed_at DESC);
CREATE INDEX ix_risk_hazard_time ON risk_assessments(hazard_type, computed_at DESC);

-- =============================================================================
-- Alerts
-- =============================================================================

CREATE TYPE alert_severity AS ENUM ('info', 'advisory', 'watch', 'warning', 'emergency');
CREATE TYPE alert_status AS ENUM ('draft', 'reviewed', 'approved', 'published', 'expired', 'cancelled');
CREATE TYPE alert_source AS ENUM ('official_government', 'platform_advisory', 'community_report', 'simulation');

CREATE TABLE alerts (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title               VARCHAR(500) NOT NULL,
    message             TEXT NOT NULL,
    hazard_type         hazard_type NOT NULL,
    severity            alert_severity NOT NULL,
    status              alert_status NOT NULL DEFAULT 'draft',
    source              alert_source NOT NULL,
    affected_area_ids   JSONB,
    affected_area_names JSONB,
    issued_at           TIMESTAMPTZ,
    expires_at          TIMESTAMPTZ,
    cancelled_at        TIMESTAMPTZ,
    issued_by_id        UUID REFERENCES users(id),
    approved_by_id      UUID REFERENCES users(id),
    is_simulation       BOOLEAN NOT NULL DEFAULT FALSE,
    source_disclaimer   TEXT NOT NULL,
    supporting_data     JSONB,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX ix_alerts_status ON alerts(status);
CREATE INDEX ix_alerts_severity ON alerts(severity);
CREATE INDEX ix_alerts_simulation ON alerts(is_simulation);

-- =============================================================================
-- Facilities
-- =============================================================================

CREATE TYPE facility_type AS ENUM (
    'shelter', 'hospital', 'medical_centre', 'relief_centre',
    'cooling_centre', 'water_point', 'food_distribution'
);
CREATE TYPE facility_status AS ENUM ('open', 'closed', 'unknown');
CREATE TYPE verification_status AS ENUM ('verified', 'unverified', 'sample_data');

CREATE TABLE facilities (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name                VARCHAR(300) NOT NULL,
    facility_type       facility_type NOT NULL,
    lat                 DOUBLE PRECISION NOT NULL,
    lng                 DOUBLE PRECISION NOT NULL,
    geom                GEOMETRY(POINT, 4326),
    address             TEXT,
    ward_id             UUID REFERENCES wards(id),
    services            JSONB,
    operating_status    facility_status NOT NULL DEFAULT 'unknown',
    capacity            INTEGER,
    current_occupancy   INTEGER,
    is_accessible       BOOLEAN NOT NULL DEFAULT FALSE,
    contact_phone       VARCHAR(50),
    contact_email       VARCHAR(255),
    operating_hours     VARCHAR(500),
    last_verified       TIMESTAMPTZ,
    verification_status verification_status NOT NULL DEFAULT 'sample_data',
    verification_note   TEXT DEFAULT 'Sample data — not verified operational information',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX ix_facilities_type ON facilities(facility_type);
CREATE INDEX ix_facilities_geom ON facilities USING GIST(geom);

-- =============================================================================
-- Incidents
-- =============================================================================

CREATE TYPE incident_category AS ENUM (
    'flooding', 'waterlogging', 'road_blockage', 'fallen_tree',
    'medical_emergency', 'extreme_heat', 'infrastructure_damage', 'other'
);

CREATE TYPE incident_status AS ENUM (
    'submitted', 'acknowledged', 'under_review', 'assigned', 'accepted',
    'in_progress', 'resolved', 'rejected', 'cancelled', 'escalated'
);

CREATE TABLE incidents (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reference_code          VARCHAR(20) UNIQUE NOT NULL,
    category                incident_category NOT NULL,
    title                   VARCHAR(500),
    description             TEXT NOT NULL,
    status                  incident_status NOT NULL DEFAULT 'submitted',
    lat                     DOUBLE PRECISION,
    lng                     DOUBLE PRECISION,
    geom                    GEOMETRY(POINT, 4326),
    landmark                VARCHAR(500),
    ward_id                 UUID REFERENCES wards(id),
    affected_people_count   INTEGER,
    is_anonymous            BOOLEAN NOT NULL DEFAULT TRUE,
    -- Personal data stored only with explicit consent
    contact_name            VARCHAR(100),
    contact_phone           VARCHAR(50),
    has_photos              BOOLEAN NOT NULL DEFAULT FALSE,
    resolved_at             TIMESTAMPTZ,
    is_simulation           BOOLEAN NOT NULL DEFAULT FALSE,
    simulation_id           UUID,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX ix_incidents_status ON incidents(status, created_at DESC);
CREATE INDEX ix_incidents_ref ON incidents(reference_code);
CREATE INDEX ix_incidents_simulation ON incidents(is_simulation);
CREATE INDEX ix_incidents_geom ON incidents USING GIST(geom);

CREATE TABLE incident_audit_entries (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    incident_id     UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    timestamp       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    action          VARCHAR(200) NOT NULL,
    actor_role      VARCHAR(50),
    actor_id        UUID REFERENCES users(id),
    note            TEXT,
    from_status     VARCHAR(50),
    to_status       VARCHAR(50)
);

CREATE INDEX ix_audit_incident ON incident_audit_entries(incident_id, timestamp DESC);

-- =============================================================================
-- Assignments
-- CRITICAL: An incident must NOT show as actively attended until responder accepts.
-- =============================================================================

CREATE TYPE assignment_status AS ENUM (
    'pending', 'accepted', 'declined', 'in_progress', 'completed', 'cancelled'
);

CREATE TABLE assignments (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    incident_id     UUID NOT NULL REFERENCES incidents(id),
    responder_id    UUID NOT NULL REFERENCES users(id),
    status          assignment_status NOT NULL DEFAULT 'pending',
    assigned_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    accepted_at     TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    notes           JSONB,
    is_simulation   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX ix_assignments_incident ON assignments(incident_id);
CREATE INDEX ix_assignments_responder ON assignments(responder_id);

-- =============================================================================
-- Simulation scenarios
-- =============================================================================

CREATE TABLE simulation_scenarios (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name                    VARCHAR(200) NOT NULL,
    hazard_type             VARCHAR(50) NOT NULL,
    severity                VARCHAR(20) NOT NULL,
    rainfall_intensity_mm_h DOUBLE PRECISION,
    rainfall_duration_hours DOUBLE PRECISION,
    temperature_c           DOUBLE PRECISION,
    humidity_pct            DOUBLE PRECISION,
    affected_area_ids       JSONB,
    duration_minutes        INTEGER,
    created_by_id           UUID REFERENCES users(id),
    status                  VARCHAR(20) NOT NULL DEFAULT 'idle',
    started_at              TIMESTAMPTZ,
    ended_at                TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- Data sources
-- =============================================================================

CREATE TABLE data_sources (
    id                              VARCHAR(50) PRIMARY KEY,
    name                            VARCHAR(100) NOT NULL,
    category                        VARCHAR(50) NOT NULL,
    base_url                        VARCHAR(500),
    is_enabled                      BOOLEAN NOT NULL DEFAULT TRUE,
    requires_auth                   BOOLEAN NOT NULL DEFAULT FALSE,
    update_frequency_minutes        INTEGER,
    freshness_threshold_minutes     INTEGER NOT NULL DEFAULT 15,
    notes                           TEXT,
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ingestion_logs (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    source_id       VARCHAR(50) NOT NULL REFERENCES data_sources(id),
    started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at     TIMESTAMPTZ,
    status          VARCHAR(20) NOT NULL,
    records_fetched INTEGER NOT NULL DEFAULT 0,
    error_message   TEXT
);

-- =============================================================================
-- Audit logs
-- =============================================================================

CREATE TABLE audit_logs (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_id        UUID REFERENCES users(id),
    action          VARCHAR(200) NOT NULL,
    resource_type   VARCHAR(100),
    resource_id     UUID,
    details         JSONB,
    ip_address      VARCHAR(45),
    timestamp       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX ix_audit_logs_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX ix_audit_logs_actor ON audit_logs(actor_id);

-- =============================================================================
-- Model versions
-- =============================================================================

CREATE TABLE model_versions (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_name          VARCHAR(100) NOT NULL,
    version             VARCHAR(50) NOT NULL,
    hazard_type         VARCHAR(20),
    model_type          VARCHAR(100),
    is_validated        BOOLEAN NOT NULL DEFAULT FALSE,
    is_active           BOOLEAN NOT NULL DEFAULT FALSE,
    training_dataset    TEXT,
    performance_metrics JSONB,
    notes               TEXT,
    file_path           VARCHAR(500),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (model_name, version)
);

-- =============================================================================
-- Seed: Initial city (Mumbai)
-- =============================================================================

INSERT INTO cities (id, name, state, country, lat, lng, timezone, bbox_north, bbox_south, bbox_east, bbox_west, is_active)
VALUES (
    'mumbai',
    'Mumbai',
    'Maharashtra',
    'India',
    19.0760,
    72.8777,
    'Asia/Kolkata',
    19.2706,
    18.8926,
    72.9797,
    72.7756,
    TRUE
);

UPDATE cities SET geom = ST_SetSRID(ST_MakePoint(lng, lat), 4326) WHERE id = 'mumbai';

-- Seed: Data sources
INSERT INTO data_sources (id, name, category, base_url, is_enabled, requires_auth, update_frequency_minutes, freshness_threshold_minutes, notes)
VALUES
    ('open-meteo', 'Open-Meteo', 'weather', 'https://api.open-meteo.com/v1', TRUE, FALSE, 15, 15, 'Free API, no key required. Use for development and prototype.'),
    ('imd', 'IMD (India Meteorological Dept)', 'weather', NULL, FALSE, TRUE, 60, 60, 'Requires authorisation from IMD. Configure IMD_API_URL and IMD_API_KEY.'),
    ('nasa-earthdata', 'NASA Earthdata', 'satellite', NULL, FALSE, TRUE, 1440, 1440, 'Requires account at https://urs.earthdata.nasa.gov'),
    ('nrsc-ndem', 'NRSC / NDEM', 'satellite', NULL, FALSE, TRUE, 1440, 1440, 'National Remote Sensing Centre. Requires access.'),
    ('openstreetmap', 'OpenStreetMap / Overpass', 'geospatial', 'https://overpass-api.de/api', TRUE, FALSE, 10080, 10080, 'Public API. Use for base mapping and facility locations.');

-- Seed: Initial model version
INSERT INTO model_versions (model_name, version, hazard_type, model_type, is_validated, is_active, notes)
VALUES
    ('flood-risk', 'rule-based-v0.1', 'flood', 'rule-based', FALSE, TRUE, 'Prototype model. Formula: (0.6 × RainfallScore) + (0.4 × VulnerabilityScore). Not scientifically validated.'),
    ('heat-risk', 'rule-based-v0.1', 'heat', 'rule-based', FALSE, TRUE, 'Prototype model. Formula: (0.7 × TempScore) + (0.3 × HumidityScore). Not scientifically validated.');
