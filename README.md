# AeroTrace: Aviation Component Lifecycle & Traceability (Working On)

AeroTrace is a full-stack application for tracking aircraft, engines, and the components installed on them, along with the lifecycle events (inspections, repairs, overhauls, and so on) recorded against each component. It gives you a single place to register assets, install and remove components, log who did what and when, and then read the whole history back as one aircraft-level traceability tree.

> **Status:** early development (API version `0.1.0`). There is no authentication or authorisation yet. Do not expose it to the public internet as-is. See [Limitations and roadmap](#limitations-and-roadmap).

[![Backend CI](https://github.com/krista9669/aerotrace/actions/workflows/backend-ci.yml/badge.svg)](https://github.com/krista9669/aerotrace/actions/workflows/backend-ci.yml)
[![Docker Build CI](https://github.com/krista9669/aerotrace/actions/workflows/docker-ci.yml/badge.svg)](https://github.com/krista9669/aerotrace/actions/workflows/docker-ci.yml)
[![CodeQL](https://github.com/krista9669/aerotrace/actions/workflows/codeql.yml/badge.svg)](https://github.com/krista9669/aerotrace/actions/workflows/codeql.yml)

---

## Table of contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Architecture](#architecture)
4. [Data model](#data-model)
5. [Business rules](#business-rules)
6. [Project structure](#project-structure)
7. [Getting started](#getting-started)
8. [Configuration](#configuration)
9. [API reference](#api-reference)
10. [Frontend](#frontend)
11. [Testing and code quality](#testing-and-code-quality)
12. [Continuous integration](#continuous-integration)
13. [Database migrations](#database-migrations)
14. [Troubleshooting](#troubleshooting)
15. [Limitations and roadmap](#limitations-and-roadmap)
16. [Contributing](#contributing)
17. [License](#license)

---

## Features

- **Fleet management** – register aircraft (registration, manufacturer, model, serial number) and view them.
- **Engine management** – register engines and optionally attach them to an aircraft.
- **Component inventory** – register parts by manufacturer, part number, serial number and type; edit them later; track their status.
- **Installations** – install a component on an engine, then record its removal. Active installations are guarded against duplicates, and removal time is validated.
- **Lifecycle events** – log timestamped events against a component, tied to the organisation responsible and the person who performed the work.
- **Organisations** – maintain the operators, maintenance shops and manufacturers that events are attributed to.
- **Aircraft traceability** – one API call returns `Aircraft → Engines → Installations → Components → Lifecycle events → Organisations`.
- **Dashboard UI** – overview metrics and recent activity, searchable and filterable tables, and a light/dark theme that is remembered between visits.
- **Health endpoint and settings page** – `/health` on the API, plus a backend connectivity check in the UI.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4 (plus hand-written CSS), Lucide icons |
| Backend | Python 3.12, FastAPI, Pydantic v2, pydantic-settings |
| Persistence | PostgreSQL 16, SQLAlchemy 2 (ORM), psycopg 3, Alembic |
| Tooling | pytest, pytest-cov, Ruff, ESLint |
| Infrastructure | Docker, Docker Compose, GitHub Actions, CodeQL |

## Architecture

```mermaid
flowchart TD
    B["Browser<br/>localhost:5173"] --> V["Vite dev server<br/>React + TypeScript"]
    V -- "/api/* (prefix stripped)" --> F["FastAPI<br/>localhost:8000"]
    subgraph Backend
        F --> R["api/routes"]
        R --> S["Pydantic schemas<br/>validation"]
        R --> M["SQLAlchemy models"]
    end
    M --> P[("PostgreSQL 16<br/>volume: aerotrace_pgdata")]
    A["Alembic migrations"] -. "creates tables" .-> P
```

- The frontend always calls `/api/...`. In development, Vite proxies this to `http://127.0.0.1:8000` and removes the `/api` prefix, so `/api/aircraft` reaches `GET /aircraft` on the backend. This is also why the backend needs no CORS configuration for local development.
- The backend is organised by layer: `api/routes` (HTTP), `schemas` (validation and serialisation), `models` (database tables), `core` (settings and DB session).
- Docker Compose runs PostgreSQL and the backend. The frontend runs separately with `npm run dev`.

## Data model

Six tables, all with UUID primary keys. Timestamps are timezone-aware.

```mermaid
erDiagram
    ORGANISATIONS ||--o{ LIFECYCLE_EVENTS : "responsible for"
    COMPONENTS ||--o{ LIFECYCLE_EVENTS : "has history"
    COMPONENTS ||--o{ INSTALLATIONS : "installed via"
    ENGINES ||--o{ INSTALLATIONS : "hosts"
    AIRCRAFT |o--o{ ENGINES : "fitted with"

    AIRCRAFT {
        uuid id PK
        string registration UK
        string manufacturer
        string model
        string serial_number UK
        timestamptz created_at
    }
    ENGINES {
        uuid id PK
        string serial_number UK
        string manufacturer
        string model
        uuid aircraft_id FK "nullable"
        timestamptz created_at
    }
    COMPONENTS {
        uuid id PK
        string part_number
        string serial_number
        string manufacturer
        string component_type
        string status "REGISTERED or INSTALLED"
        timestamptz created_at
    }
    INSTALLATIONS {
        uuid id PK
        uuid component_id FK
        uuid engine_id FK
        timestamptz installed_at
        timestamptz removed_at "NULL = active"
        text installation_notes
    }
    LIFECYCLE_EVENTS {
        uuid id PK
        uuid component_id FK
        uuid organisation_id FK
        string event_type
        text description
        string performed_by
        timestamptz occurred_at
        timestamptz recorded_at
    }
    ORGANISATIONS {
        uuid id PK
        string name
        string organisation_type
        string code UK
        timestamptz created_at
    }
```

| Table | Key columns | Constraints |
|---|---|---|
| `aircraft` | `registration`, `manufacturer`, `model`, `serial_number`, `created_at` | `registration` unique; `serial_number` unique |
| `engines` | `serial_number`, `manufacturer`, `model`, `aircraft_id` (nullable FK), `created_at` | `serial_number` unique |
| `components` | `part_number`, `serial_number`, `manufacturer`, `component_type`, `status` (default `REGISTERED`), `created_at` | (`manufacturer`, `part_number`, `serial_number`) unique |
| `installations` | `component_id` FK, `engine_id` FK, `installed_at`, `removed_at` (nullable), `installation_notes` | – |
| `lifecycle_events` | `component_id` FK, `organisation_id` FK, `event_type`, `description`, `performed_by`, `occurred_at`, `recorded_at` | – |
| `organisations` | `name`, `organisation_type`, `code`, `created_at` | `code` unique |

**Two timestamps on events.** `occurred_at` is when the work happened (supplied by the client). `recorded_at` is when the row was written (set by the server), so back-dated entries remain distinguishable from real-time ones.

**An installation with `removed_at = NULL` is the active installation.** Installation history is never deleted. Removing a component sets `removed_at`, which preserves the full record.

## Business rules

These are enforced by the backend, not just the UI:

| Rule | Behaviour |
|---|---|
| Uniqueness | Duplicate aircraft registration or serial number, engine serial number, component identity, or organisation code returns `409 Conflict` |
| Install precondition | A component can only be installed if its status is `REGISTERED`; otherwise `409` |
| One active installation | A component cannot be installed again while it has an installation with no `removed_at`; otherwise `409` |
| Concurrency safety | Install and remove lock the relevant row (`SELECT ... FOR UPDATE`) so simultaneous requests cannot double-install or double-remove |
| Status transitions | Installing sets the component to `INSTALLED`; removing sets it back to `REGISTERED` |
| Removal validation | A component cannot be removed twice (`409`), and the removal time must be later than the installation time (`422`) |
| Default removal time | If `removed_at` is omitted on removal, the current UTC time is used |
| Timezone required | `installed_at`, `removed_at` and `occurred_at` must include a timezone offset, or the request is rejected with `422` |
| Referential checks | Referencing a missing aircraft, engine, component or organisation returns `404` |
| Field limits | Text fields are length-checked (for example registration ≤ 30 chars, organisation name ≤ 200) |

### Component status lifecycle

```mermaid
stateDiagram-v2
    [*] --> REGISTERED : POST /components
    REGISTERED --> INSTALLED : POST /installations<br/>(no active installation)
    INSTALLED --> REGISTERED : POST /installations/{id}/remove<br/>(removed_at > installed_at)
    INSTALLED --> INSTALLED : install again → 409
```

### Install and remove flow

```mermaid
sequenceDiagram
    actor U as Client
    participant API as FastAPI
    participant DB as PostgreSQL
    U->>API: POST /installations
    API->>DB: SELECT component FOR UPDATE
    alt component missing
        API-->>U: 404
    else status is not REGISTERED
        API-->>U: 409
    else engine missing
        API-->>U: 404
    else active installation exists
        API-->>U: 409
    else all checks pass
        API->>DB: INSERT installation, set status = INSTALLED
        API-->>U: 201 Created
    end
    Note over U,DB: Later: POST /installations/{id}/remove
    U->>API: removed_at (optional)
    API->>DB: SELECT installation FOR UPDATE
    alt already removed
        API-->>U: 409
    else removed_at <= installed_at
        API-->>U: 422
    else valid
        API->>DB: set removed_at, status = REGISTERED
        API-->>U: 200 OK
    end
```

## Project structure

```text
aerotrace/
├── .env.example                  # Postgres credentials template for Docker Compose
├── docker-compose.yml            # postgres + backend services
├── .github/workflows/
│   ├── backend-ci.yml            # lint, format, tests + coverage, migrations
│   ├── docker-ci.yml             # builds the backend image
│   └── codeql.yml                # CodeQL security analysis
│
├── backend/
│   ├── Dockerfile
│   ├── alembic.ini
│   ├── requirements.txt          # pinned runtime dependencies
│   ├── requirements-dev.txt      # + pytest, httpx, ruff, pytest-cov
│   ├── app/
│   │   ├── main.py               # FastAPI app, router registration, /health
│   │   ├── core/
│   │   │   ├── config.py         # Settings (reads DATABASE_URL)
│   │   │   └── database.py       # engine, SessionLocal, Base, get_db()
│   │   ├── models/entities.py    # SQLAlchemy models
│   │   ├── schemas/              # Pydantic request/response models
│   │   └── api/routes/           # aircraft, engines, components, installations,
│   │                             # lifecycle_events, organisations, traceability
│   ├── migrations/               # Alembic environment + versions/
│   ├── tests/                    # pytest suite (one file per route module + models)
│   └── test_db.py                # manual DB connectivity check script
│
└── frontend/
    ├── package.json
    ├── vite.config.ts            # dev server on :5173, /api proxy to :8000
    └── src/
        ├── main.tsx
        ├── App.tsx               # shell, navigation, dashboard, fleet, engines,
        │                         # components, installations
        ├── Home.tsx              # landing page
        ├── LifecycleEvents.tsx   # lifecycle event log and form
        ├── Traceability.tsx      # aircraft traceability explorer
        ├── Settings.tsx          # theme and backend connectivity check
        └── *.css
```

## Getting started

### Prerequisites

- [Docker](https://www.docker.com/) with Docker Compose v2
- [Node.js](https://nodejs.org/) 22 or newer, with npm
- Git
- *(Only for running the backend without Docker)* Python 3.12 and a PostgreSQL 16 instance

### 1. Clone

```bash
git clone https://github.com/krista9669/aerotrace.git
cd aerotrace
```

### 2. Configure the database credentials

```bash
cp .env.example .env
```

Edit `.env` and set a real password:

```env
POSTGRES_DB=aerotrace
POSTGRES_USER=aerotrace
POSTGRES_PASSWORD=change_me
```

`.env` is for local use only. Never commit it.

### 3. Start PostgreSQL and the backend

```bash
docker compose up --build -d
```

Compose waits for the Postgres healthcheck to pass before starting the backend.

### 4. Create the database tables (required)

**The container does not run migrations automatically.** On a fresh database, apply them once:

```bash
docker compose exec backend alembic upgrade head
```

Without this step the API starts and `/health` responds, but every data endpoint fails because the tables do not exist.

### 5. Verify the backend

```bash
curl http://localhost:8000/health
# {"status":"healthy","service":"AeroTrace API","version":"0.1.0"}
```

Interactive API docs are at <http://localhost:8000/docs>.

### 6. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>.

### Local URLs

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:8000 |
| Swagger UI | http://localhost:8000/docs |
| ReDoc | http://localhost:8000/redoc |
| PostgreSQL | localhost:5432 |

### A first walkthrough

Following this order exercises the whole model. Swagger UI at `/docs` is the quickest way to try it, or use the UI.

```bash
# 1. An aircraft
curl -X POST localhost:8000/aircraft -H 'Content-Type: application/json' -d '{
  "registration": "VT-XYZ", "manufacturer": "Airbus",
  "model": "A320neo", "serial_number": "AIR-2026-001"}'

# 2. An engine attached to it (use the aircraft "id" from step 1)
curl -X POST localhost:8000/engines -H 'Content-Type: application/json' -d '{
  "serial_number": "ENG-001", "manufacturer": "CFM",
  "model": "LEAP-1A", "aircraft_id": "<AIRCRAFT_ID>"}'

# 3. A component
curl -X POST localhost:8000/components -H 'Content-Type: application/json' -d '{
  "part_number": "PN-100", "serial_number": "SN-0001",
  "manufacturer": "Honeywell", "component_type": "Fuel pump"}'

# 4. An organisation
curl -X POST localhost:8000/organisations -H 'Content-Type: application/json' -d '{
  "name": "Example MRO", "organisation_type": "MRO", "code": "EXMRO"}'

# 5. Install the component on the engine (note the timezone offset)
curl -X POST localhost:8000/installations -H 'Content-Type: application/json' -d '{
  "component_id": "<COMPONENT_ID>", "engine_id": "<ENGINE_ID>",
  "installed_at": "2026-11-20T09:00:00+05:30", "installation_notes": "Initial fit"}'

# 6. Log a lifecycle event
curl -X POST localhost:8000/lifecycle-events -H 'Content-Type: application/json' -d '{
  "component_id": "<COMPONENT_ID>", "organisation_id": "<ORGANISATION_ID>",
  "event_type": "INSPECTION", "performed_by": "A. Engineer",
  "description": "Borescope inspection, no findings",
  "occurred_at": "2026-11-21T10:30:00+05:30"}'

# 7. Read the full history
curl localhost:8000/aircraft/<AIRCRAFT_ID>/traceability
```

### Stopping and resetting

```bash
docker compose down        # stop containers, keep data
docker compose down -v     # stop containers AND delete the database volume
```

## Configuration

| Variable | Used by | Description |
|---|---|---|
| `POSTGRES_DB` | Docker Compose | Database name |
| `POSTGRES_USER` | Docker Compose | Database user |
| `POSTGRES_PASSWORD` | Docker Compose | Database password |
| `DATABASE_URL` | Backend, Alembic | SQLAlchemy URL, format `postgresql+psycopg://USER:PASSWORD@HOST:PORT/DB` |

Compose builds `DATABASE_URL` for the backend container from the `POSTGRES_*` values (host `postgres`). `DATABASE_URL` is **required**: the backend fails at import time if it is missing. `Settings` also reads a `.env` file from the backend's working directory.

### Running the backend without Docker

```bash
# Start only the database
docker compose up -d postgres

cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt

export DATABASE_URL="postgresql+psycopg://aerotrace:change_me@localhost:5432/aerotrace"
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Use the same credentials you put in `.env`. On Windows PowerShell, set the variable with `$env:DATABASE_URL = "..."`.

## API reference

Base URL: `http://localhost:8000`. All request and response bodies are JSON. IDs are UUIDs. Full schemas and a try-it-out console are in Swagger UI at `/docs`.

**Pagination.** List endpoints accept `skip` (default `0`) and `limit` (default `100`, maximum `500`).

### Health

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Service status and version |

### Aircraft

| Method | Path | Description | Success |
|---|---|---|---|
| POST | `/aircraft` | Register an aircraft | 201 |
| GET | `/aircraft` | List aircraft | 200 |
| GET | `/aircraft/{aircraft_id}` | Get one aircraft | 200 |
| GET | `/aircraft/{aircraft_id}/traceability` | Full nested traceability tree | 200 |

### Engines

| Method | Path | Description | Success |
|---|---|---|---|
| POST | `/engines` | Register an engine (optional `aircraft_id`) | 201 |
| GET | `/engines` | List engines | 200 |
| GET | `/engines/{engine_id}` | Get one engine | 200 |

### Components

| Method | Path | Description | Success |
|---|---|---|---|
| POST | `/components` | Register a component | 201 |
| GET | `/components` | List components | 200 |
| GET | `/components/{component_id}` | Get one component | 200 |
| PUT | `/components/{component_id}` | Replace all editable fields (full update, every field required) | 200 |

### Installations

| Method | Path | Description | Success |
|---|---|---|---|
| POST | `/installations` | Install a component on an engine | 201 |
| GET | `/installations` | List installations. Filters: `component_id`, `engine_id`. Newest first | 200 |
| GET | `/installations/{installation_id}` | Get one installation | 200 |
| POST | `/installations/{installation_id}/remove` | Record removal; body `{"removed_at": "..."}` is optional | 200 |

### Lifecycle events

| Method | Path | Description | Success |
|---|---|---|---|
| POST | `/lifecycle-events` | Record an event | 201 |
| GET | `/lifecycle-events` | List events. Filters: `component_id`, `organisation_id`, `event_type`. Newest first | 200 |
| GET | `/lifecycle-events/{event_id}` | Get one event | 200 |

The UI offers these event types: `INSPECTION`, `MAINTENANCE`, `REPAIR`, `OVERHAUL`, `CERTIFICATION`, `REPLACEMENT`, `TEST`, `OTHER`. The API itself accepts any string up to 50 characters.

### Organisations

| Method | Path | Description | Success |
|---|---|---|---|
| POST | `/organisations` | Register an organisation | 201 |
| GET | `/organisations` | List organisations | 200 |

### Error responses

| Code | Meaning |
|---|---|
| `404` | Referenced record does not exist |
| `409` | Uniqueness conflict, wrong component status, duplicate active installation, or already removed |
| `422` | Validation error (bad field, missing timezone, removal not after installation) |

### Traceability response shape

```json
{
  "aircraft": { "id": "…", "registration": "VT-XYZ", "…": "…" },
  "engines": [
    {
      "engine": { "id": "…", "serial_number": "ENG-001", "…": "…" },
      "installations": [
        {
          "installation": { "installed_at": "…", "removed_at": null, "…": "…" },
          "component": {
            "component": { "part_number": "PN-100", "status": "INSTALLED", "…": "…" },
            "lifecycle_events": [
              {
                "event": { "event_type": "INSPECTION", "occurred_at": "…", "…": "…" },
                "organisation": { "name": "Example MRO", "code": "EXMRO", "…": "…" }
              }
            ]
          }
        }
      ]
    }
  ]
}
```

How the traceability tree is nested:

```mermaid
flowchart LR
    AC["Aircraft"] --> EN["Engines"]
    EN --> IN["Installations<br/>newest first"]
    IN --> CO["Component"]
    CO --> EV["Lifecycle events<br/>by occurred_at, newest first"]
    EV --> OR["Organisation"]
```

Engines with no installations return an empty `installations` list, and an aircraft with no engines returns an empty `engines` list. Installations are ordered newest first, and events are ordered by `occurred_at` descending.

## Frontend

A single-page React app. Navigation is handled in app state (no URL routing), with these views:

| View | What it does |
|---|---|
| Home | Landing page with entry points to each module |
| Overview | Counts of aircraft, engines, components (registered vs installed), installations and events, plus recent activity |
| Fleet | Register and search aircraft; jump to an aircraft's traceability |
| Engines | Register and search engines, optionally linking an aircraft |
| Components | Register, edit and search components; filter by status |
| Installations | Install components, record removals; filter active vs removed |
| Lifecycle Events | Log events and filter by type |
| Traceability | Pick an aircraft and explore engines, installations, components and event history |
| Settings | Light/dark theme (saved in `localStorage`), backend connectivity check, data refresh |

Commands, run from `frontend/`:

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server with hot reload on port 5173 |
| `npm run build` | Type-check (`tsc -b`) and produce a production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |

> The production build is static files only. The `/api` proxy exists in the Vite **dev** server, so a deployment needs a reverse proxy (or equivalent) that maps `/api/*` to the backend and strips the prefix.

## Testing and code quality

The backend test suite is in `backend/tests/` and uses pytest with FastAPI's `TestClient`. Tests replace the database session with mocks, so they run **without a live database**.

```bash
cd backend
pip install -r requirements-dev.txt

python -m pytest --cov=app --cov-report=term-missing   # tests + coverage
ruff check .                                           # lint
ruff format --check .                                  # formatting (use `ruff format .` to fix)
```

CI fails the build if coverage drops below **90%**.

`backend/test_db.py` is not part of the automated suite. It is a small script that checks the database connection:

```bash
cd backend && python test_db.py
```

The frontend currently has linting (`npm run lint`) but no automated tests.

## Continuous integration

| Workflow | Trigger | What it checks |
|---|---|---|
| **Backend CI** | push / PR to `main` | Installs dependencies, verifies the app imports, runs `ruff check` and `ruff format --check`, runs pytest with a 90% coverage gate, then runs `alembic upgrade head` and `alembic check` against a Postgres 16 service container |
| **Docker Build CI** | push / PR to `main` touching `backend/`, `docker-compose.yml` or the workflow; also manual | Builds the backend Docker image (no push) |
| **CodeQL** | push / PR to `main`, plus weekly (Fridays 03:30 UTC) | Static security analysis |

`alembic check` fails if the models and migrations have drifted apart, so remember to generate a migration whenever you change `models/entities.py`.

## Database migrations

Alembic is configured in `backend/alembic.ini` and `backend/migrations/`. The database URL comes from `DATABASE_URL` (not from `alembic.ini`).

```bash
# Inside the container
docker compose exec backend alembic upgrade head
docker compose exec backend alembic current
docker compose exec backend alembic history

# Create a new migration after changing the models (from backend/, with DATABASE_URL set)
alembic revision --autogenerate -m "describe the change"
alembic upgrade head
alembic downgrade -1          # roll back one revision
```

The initial migration, `78282062446d_create_initial_core_tables`, creates all six tables. Always review autogenerated migrations before committing them.

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| `relation "aircraft" does not exist` or `500` errors on data endpoints | Migrations have not been applied. Run `docker compose exec backend alembic upgrade head` |
| Backend exits at start with a pydantic validation error mentioning `DATABASE_URL` | The variable is not set. In Docker, make sure `.env` exists in the repo root; outside Docker, export `DATABASE_URL` |
| Compose warns that `POSTGRES_*` variables are not set | You skipped `cp .env.example .env` |
| UI shows the backend as unreachable or lists are empty | Backend is not running on port 8000. Check `docker compose ps` and `docker compose logs -f backend` |
| `port is already allocated` for 5432 or 8000 | Another Postgres or service is using the port. Stop it or change the host-side port in `docker-compose.yml` |
| `422` with "must include a timezone" | Send datetimes with an offset, for example `2026-11-20T09:00:00Z` or `…+05:30` |
| `409` "Component must have REGISTERED status" | The component is already installed (or has another status). Remove its active installation first |
| Changed the Postgres password in `.env` but login still fails | The volume keeps the original credentials. Run `docker compose down -v` to recreate it (this deletes all data) |

## Limitations and roadmap

Current limitations, worth knowing before relying on the data:

- **No authentication, authorisation or audit log.** Anyone who can reach the API can read and change everything.
- **Records cannot be deleted** through the API. There are no `DELETE` endpoints.
- **Aircraft and engines are create and read only.** Only components can be updated.
- **Installations are engine-level.** Components attach to engines, not directly to airframes or other parents.
- **`status` on a component is a free-form string** and can be set to anything through `PUT /components/{id}`. The install flow only recognises `REGISTERED` and `INSTALLED`.
- **Lifecycle events are not created automatically** when a component is installed or removed. Log them explicitly.
- **No filtering, searching or sorting on the server** for aircraft, engines, components or organisations. The UI filters the loaded data client-side, and list calls cap out at 500 rows per request.
- **The traceability endpoint loads an aircraft's whole history** in one response, with no pagination.
- **Migrations are a manual step** and are not run on container start.
- **Docker Compose covers only the database and API.** There is no production frontend image or deployment configuration yet.

Ideas for future work:

- User accounts and role-based access control
- Server-side search, filtering and pagination across all resources
- Automatic lifecycle events on install and remove
- Maintenance scheduling and reminders
- Document and certificate attachments
- Audit trail and data export
- QR-code component identification
- Frontend tests and a production deployment setup

## Contributing

1. Fork the repository and create a branch: `git checkout -b feature/short-description`
2. Make your change, adding or updating tests where it touches backend behaviour.
3. Run the checks locally, since CI enforces them:
   ```bash
   cd backend
   ruff check . && ruff format --check .
   python -m pytest --cov=app --cov-fail-under=90
   alembic upgrade head && alembic check     # needs a running Postgres and DATABASE_URL
   cd ../frontend && npm run lint && npm run build
   ```
4. If you changed `models/entities.py`, include an Alembic migration.
5. Open a pull request against `main` describing what changed and why.

## License

No license has been specified yet, which means the code is under default copyright and all rights are reserved. Add a `LICENSE` file (for example MIT or Apache-2.0) before accepting outside contributions or redistributing the project.
