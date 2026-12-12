# CLIMAGUARD
## Climate Intelligence, Early Warning & Community Resilience Network

**Detect. Alert. Guide. Respond.**

> Pilot city: Mumbai, Maharashtra, India  
> Primary hazards: Urban flooding and extreme heat

---

## What is CLIMAGUARD?

CLIMAGUARD is a full-stack climate intelligence and community disaster response platform. It connects real-time environmental data, geospatial risk assessment, public warnings, community incident reporting, emergency response coordination, and disaster simulation into a single cohesive system.

This is not a weather website or a static dashboard. It is a production-oriented platform designed to support informed decisions before, during, and after climate events.

---

## Quick Start

### Prerequisites
- Node.js 20+
- Python 3.11+
- Docker + Docker Compose (for database and Redis)

### 1 — Clone and configure

```bash
git clone <repo-url>
cd CLIMAGUARD
cp .env.example .env
# Edit .env — the defaults work for local dev without changing anything
```

### 2 — Start infrastructure (database + Redis)

```bash
docker-compose up -d postgres redis
```

### 3 — Frontend

```bash
cd frontend
npm install
npm run dev
# Open http://localhost:5173
```

### 4 — Backend

```bash
cd backend
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS/Linux
source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload
# API docs at http://localhost:8000/api/docs
```

### 5 — Seed demo data

```bash
cd backend
python -m database.seeds.seed_demo_data
```

This creates demo accounts:

| Role | Email | Password |
|---|---|---|
| Admin | admin@climaguard.demo | AdminDemo2026! |
| Responder | responder1@climaguard.demo | Responder2026! |
| Responder | responder2@climaguard.demo | Responder2026! |
| Researcher | researcher@climaguard.demo | Research2026! |

---

## Platform Routes

### Public (no login required)

| Route | Description |
|---|---|
| `/` | Scroll-driven landing page — day/night, live weather, risk scenes |
| `/portal` | Mobile-first citizen portal |
| `/incidents/submit` | Incident submission (no account needed) |
| `/login` | Sign in for admin/responder/researcher |

### Operational platform (login required for most)

| Route | Description |
|---|---|
| `/dashboard` | Authority operations dashboard |
| `/map` | Interactive MapLibre GL map |
| `/alerts` | Alert lifecycle management |
| `/facilities` | Essential facility directory |
| `/incidents` | Incident management (authority view) |
| `/incidents/:id` | Incident detail + assignment |
| `/responders` | Responder portal — accept/decline/update |
| `/simulation` | Simulation mode — configure + run scenarios |
| `/analytics` | Research, charts, model details |
| `/assistant` | Multilingual citizen AI assistant |
| `/settings` | Platform preferences |

---

## Architecture

```
CLIMAGUARD/
├── frontend/              React 19 · TypeScript · Vite · Tailwind · MapLibre
├── backend/               Python · FastAPI · SQLAlchemy · PostGIS
├── ml-engine/             Risk models (Phase 6)
├── geospatial/            Spatial processing scripts
├── data-pipelines/        Weather + satellite ingestion workers
├── database/              PostgreSQL schema · Alembic migrations · seed data
├── tests/                 pytest · Vitest · Playwright (e2e)
├── docs/                  Architecture + API documentation
├── infrastructure/        Docker · nginx · GitHub Actions CI
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Backend API

Base URL: `http://localhost:8000/api/v1`  
Swagger docs: `http://localhost:8000/api/docs`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/weather/current` | — | Live weather (Open-Meteo) |
| GET | `/weather/risk` | — | Flood + heat risk assessment |
| POST | `/auth/register` | — | Citizen registration |
| POST | `/auth/login` | — | Login (all roles) |
| GET | `/auth/me` | Bearer | Current user profile |
| POST | `/auth/admin/create-user` | Admin | Create admin/responder/researcher |
| POST | `/incidents/` | — | Submit citizen incident |
| GET | `/incidents/track/{ref}` | — | Track by reference code |
| GET | `/incidents/admin/list` | Admin | All incidents |
| PATCH | `/incidents/admin/{id}/status` | Admin | Update incident status |
| POST | `/incidents/admin/{id}/assign` | Admin | Assign responder |
| GET | `/alerts/` | — | Published alerts |
| POST | `/alerts/` | Admin | Create draft alert |
| PATCH | `/alerts/{id}/status` | Admin | Advance alert lifecycle |
| GET | `/facilities/` | — | Facility directory |
| POST | `/facilities/` | Admin | Add facility |
| GET | `/responders/my/assignments` | Responder | Own assignments |
| POST | `/responders/assignments/{id}/accept` | Responder | **Explicit acceptance** |
| POST | `/responders/assignments/{id}/decline` | Responder | Decline + return to review |
| POST | `/responders/assignments/{id}/update` | Responder | Progress + completion |
| GET | `/analytics/sources/health` | — | Data source status |
| GET | `/analytics/models` | Researcher/Admin | Model registry |
| GET | `/analytics/risk/history` | Researcher/Admin | Historical risk data |

---

## Running Tests

### Backend

```bash
cd backend
pytest ../tests/backend/test_risk_engine.py -v
pytest ../tests/backend/test_incidents_api.py -v
pytest ../tests/backend/test_weather_service.py -v
```

### Frontend

```bash
cd tests/frontend
npx vitest run --config vitest.config.ts
```

---

## Development Phases

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation: design system, landing page, dashboard, auth | ✅ Complete |
| 2 | Environmental intelligence: weather, flood + heat risk | ✅ Complete |
| 3 | Operational platform: alerts, facilities, map, citizen portal | ✅ Complete |
| 4 | Community response: incidents, assignments, responder portal | ✅ Complete |
| 5 | Simulation mode | ✅ Complete |
| 6 | Analytics, AI assistant, ML model framework | ✅ Complete |
| 7 | Tests, CI, production deployment | ✅ Complete |

---

## Key Design Principles

**Data integrity**
- Risk scores are always labelled as prototype estimates — never claimed as official warnings
- Stale data is surfaced with a clear indicator — never silently used as fresh
- LST (satellite surface temp) always carries a disclaimer distinguishing it from air temperature

**Simulation isolation**
- Simulation mode is permanently bannered when active
- Simulated alerts never reach real notification channels
- Simulated incidents never enter the live queue

**Assignment workflow**
- An incident is never shown as actively attended until the responder explicitly accepts
- Admin assigning moves incident to `assigned` (pending), not `accepted`
- Only `POST /responders/assignments/{id}/accept` triggers `accepted` status

**Facility data**
- All records carry verification status (`verified` / `unverified` / `sample_data`)
- Sample data always shows a disclaimer
- Capacity is never shown as confirmed without actual data

---

## Important Disclaimers

- Risk assessments are configurable prototype-level estimates, not validated scientific standards.
- Platform advisories are distinct from official IMD or government warnings.
- Simulation mode is strictly isolated from real operations.
- Facility data is sample/demonstration unless explicitly verified.
- Model performance metrics are not claimed without actual validation results.

---

## Licence

See LICENCE for terms.
