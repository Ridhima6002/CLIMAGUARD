# CLIMAGUARD Architecture

## Overview

CLIMAGUARD is a full-stack climate intelligence and community disaster response platform. It is structured as a maintainable monolith with clear module boundaries, designed to allow individual modules to be extracted into separate services as scale requires.

---

## Repository Layout

```
CLIMAGUARD/
├── frontend/              React 19 + TypeScript + Vite
├── backend/               Python + FastAPI
├── ml-engine/             Risk models + explainability
├── geospatial/            Spatial processing scripts
├── data-pipelines/        Weather + satellite ingestion
├── database/              Schema, migrations, seeds
├── tests/                 Frontend, backend, E2E
├── docs/                  This documentation
├── infrastructure/        Docker, CI/CD, cloud
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Frontend Architecture

**Stack:** React 19 · TypeScript · Vite · Tailwind CSS · MapLibre GL JS · Framer Motion · GSAP

**Key patterns:**
- **TanStack Query** for all server state (weather, risk, incidents)
- **Zustand** for client state (theme, simulation mode, map layers)
- **React Hook Form + Zod** for form validation
- **React Router v6** for routing
- **Component hierarchy:** Page → Layout → Section → Component → UI primitive

**Day/night theming:**
- Determined by Mumbai local time (UTC+5:30) in auto mode
- Manual override via toggle
- Applied via Tailwind `dark:` classes
- Completely independent from risk calculations

**Scroll-driven landing page:**
- GSAP ScrollTrigger for scene transitions
- Framer Motion for entrance animations
- Respects `prefers-reduced-motion`
- Five scenes: Hero → Flood Intel → Heat Intel → Community → Enter Platform

---

## Backend Architecture

**Stack:** Python 3.11 · FastAPI · SQLAlchemy (async) · Alembic · Pydantic

**API versioning:** All routes under `/api/v1/`

**Implemented routes:**
- `GET /api/v1/weather/current` — Live weather from Open-Meteo
- `GET /api/v1/weather/risk` — Flood + heat risk assessment
- `POST /api/v1/incidents/` — Submit citizen incident report
- `GET /api/v1/incidents/track/{ref}` — Track by reference code

**Planned routes (Phase 3–6):**
- `/api/v1/auth` — JWT authentication
- `/api/v1/alerts` — Alert lifecycle management
- `/api/v1/facilities` — Facility directory
- `/api/v1/map/layers` — GeoJSON layers
- `/api/v1/simulations` — Simulation management
- `/api/v1/analytics` — Historical data and model outputs
- `/api/v1/assistant/chat` — Multilingual AI assistant
- WebSocket channels for live dashboard updates

---

## Database Schema

**Primary:** PostgreSQL 15+ with PostGIS

**Core tables:**
| Table | Purpose |
|---|---|
| `users` | Authentication and role management |
| `cities` | City configuration with PostGIS geometry |
| `wards` | Ward boundaries (MultiPolygon) |
| `weather_observations` | Timestamped weather records per source |
| `risk_assessments` | Computed flood/heat risk with model provenance |
| `alerts` | Full lifecycle: Draft → Approved → Published → Expired |
| `facilities` | Shelters, hospitals, cooling centres (sample data flagged) |
| `incidents` | Citizen reports with secure reference codes |
| `incident_audit_entries` | Full status history |
| `assignments` | Responder assignments — explicit acceptance required |
| `simulation_scenarios` | Isolated simulation records |
| `data_sources` | Source registry with freshness tracking |
| `ingestion_logs` | Per-fetch logs for observability |
| `audit_logs` | Full admin action audit trail |
| `model_versions` | ML model registry with validation status |

---

## Risk Engine

**Current:** Rule-based prototype (v0.1)

**Flood risk:**
```
FloodRisk = (0.6 × RainfallScore) + (0.4 × VulnerabilityScore)
```
- RainfallScore: derived from 1h and 24h precipitation (IMD classification reference)
- VulnerabilityScore: placeholder (40/100) until geospatial data loaded
- Scale: 0–100 → Low (0–30) · Moderate (31–60) · High (61–80) · Critical (81–100)

**Heat risk:**
```
HeatRisk = (0.7 × TemperatureScore) + (0.3 × HumidityScore)
```
- TemperatureScore: 0 at 25°C, 100 at 48°C
- HumidityScore: humidity × temperature factor (heat stress amplification)
- Heat index computed via Steadman/NWS approximation

**Important limitations:**
- Prototype estimates — not validated against real flood or heat events
- Vulnerability inputs are placeholders pending geospatial data loading
- Street-level flooding cannot be detected from weather data alone
- LST (satellite land surface temperature) ≠ air temperature — always labelled distinctly

**Planned ML models (Phase 6):**
- Logistic Regression, Random Forest, XGBoost for flood classification
- Random Forest, XGBoost for heat risk regression
- SHAP for explainability
- Validation using spatially and temporally appropriate datasets only

---

## Data Sources

| Source | Category | Access | Status |
|---|---|---|---|
| Open-Meteo | Weather | Public, no key | Implemented |
| IMD | Weather | Requires authorisation | Planned |
| NASA Earthdata | Satellite | Registration required | Planned |
| NRSC / NDEM | Satellite/Elevation | Requires access | Planned |
| OpenStreetMap | Geospatial | Public | Planned |
| data.gov.in | Administrative | Public | Planned |

---

## Simulation Mode

Simulation is a first-class feature with strict isolation:

1. All simulated data carries `is_simulation = TRUE` in the database
2. The `SIMULATION ACTIVE` banner is permanently displayed when active
3. Simulated alerts are **never** sent to real notification channels
4. Simulated weather values are **never** mixed with real observations
5. Simulated responders are **never** shown as real deployed personnel
6. Simulation and real incident queues are logically separated
7. Simulation scenarios are logged with full audit history

---

## Security

- JWT authentication for admin, responder and researcher roles
- Citizens access public endpoints without authentication
- Role-based access control (RBAC) on all sensitive routes
- Secure incident reference codes (non-sequential, cryptographically random)
- Location data only used with explicit consent
- Personal contact information stored only when user opts in
- Input validation via Pydantic (backend) and Zod (frontend)
- Audit logs for all admin actions
- Rate limiting on auth and incident submission endpoints

---

## Deployment

**Frontend:** Vercel or equivalent static hosting
**Backend:** Render or cloud VM with uvicorn + nginx
**Database:** Managed PostgreSQL with PostGIS (Supabase, Aiven, or cloud-managed)
**Redis:** Upstash or cloud-managed Redis
**Object storage:** MinIO (self-hosted) or AWS S3-compatible

---

## Development Phase Status

| Phase | Description | Status |
|---|---|---|
| Phase 1 | Foundation, design system, landing page, authentication | In progress |
| Phase 2 | Environmental intelligence, weather, flood/heat risk | Prototype implemented |
| Phase 3 | Operational dashboard, map, alerts, citizen portal | In progress |
| Phase 4 | Incident management, responders, volunteers | Planned |
| Phase 5 | Simulation mode | In progress |
| Phase 6 | AI assistants, ML models, explainability | Planned |
| Phase 7 | Testing, security hardening, deployment | Planned |
