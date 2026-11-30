# AeroTrace — Aviation Component Lifecycle & Traceability System

AeroTrace is a full-stack aviation asset management and component lifecycle tracking application designed to manage aircraft, engines, components, installations, and lifecycle records through a unified platform.

The system provides structured asset registration, component installation and removal tracking, lifecycle event management, and aircraft-level traceability. It aims to make aviation asset records easier to manage, navigate, and audit through a centralized interface.

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Application Modules](#application-modules)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Database Overview](#database-overview)
- [API Overview](#api-overview)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Running the Application](#running-the-application)
- [API Documentation](#api-documentation)
- [Future Enhancements](#future-enhancements)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

Aviation components undergo multiple stages throughout their operational lifecycle, including registration, installation, inspection, maintenance, removal, and replacement.

Maintaining accurate records of these activities is essential for understanding component history and tracking asset configurations.

AeroTrace addresses this by providing a centralized system that connects:

- Aircraft records
- Engine records
- Component records
- Installation and removal records
- Lifecycle events
- Organisation information
- Component traceability

Rather than treating these records as isolated entities, AeroTrace connects them to provide a structured view of how components move through an aircraft's lifecycle.

## Key Features

### 1. Centralized Dashboard

The Home page acts as the main entry point to the application, providing navigation to the different operational modules.

The Operations Overview provides a consolidated view of registered assets and recent activity.

### 2. Fleet Management

Manage aircraft information through a centralized fleet module.

Features include:
- Register new aircraft.
- Store aircraft registration details.
- Record manufacturer and model information.
- Maintain aircraft serial numbers.
- View individual aircraft records.
- Access aircraft-level traceability.

### 3. Engine Management

Maintain engine records and associate engines with aircraft.

Features include:
- Register engines.
- Record engine serial numbers.
- Store manufacturer and model details.
- Associate engines with aircraft.
- Retrieve individual engine records.

### 4. Component Management

Maintain a centralized inventory of aviation components.

Features include:
- Register components.
- Store part numbers and serial numbers.
- Record manufacturer and component type.
- Track component status.
- Update component information.
- Distinguish between registered and installed components.

### 5. Installation Management

Track the installation and removal of components on engines.

Features include:
- Install registered components onto engines.
- Record installation timestamps.
- Maintain installation notes.
- Retrieve installation records.
- Record component removal timestamps.
- Update component status following installation or removal.

The backend enforces installation constraints, including preventing duplicate active installations and ensuring that removal occurs after installation.

### 6. Lifecycle Event Management

Maintain a chronological record of component-related lifecycle activities.

Each lifecycle event contains:
- Associated component
- Organisation responsible
- Event type
- Event description
- Person who performed the activity
- Event timestamp

This provides a structured history of component-related activities.

### 7. Component Traceability

AeroTrace connects aircraft, engines, installations, components, lifecycle events, and associated organisations.

The traceability module retrieves nested aircraft-level information, allowing users to follow component records and their associated history.

The traceability structure follows:

**Aircraft → Engines → Installations → Components → Lifecycle Events → Organisations**

This provides a consolidated view of the relationships between aviation assets and their lifecycle records.

### 8. Settings and Theme Management

The application includes a settings module with:
- Light and dark themes.
- Persistent theme preference.
- Backend connectivity check.
- Dashboard data refresh.
- Application and technology information.

---

## Application Modules

| Module | Purpose |
|---|---|
| Home | Main application landing page and navigation |
| Overview | Consolidated dashboard and recent activity |
| Fleet | Aircraft registration and management |
| Engines | Engine registration and management |
| Components | Component inventory and status management |
| Installations | Component installation and removal tracking |
| Lifecycle Events | Component lifecycle activity records |
| Traceability | Aircraft-level component history |
| Settings | Appearance and system connectivity |

---

## Technology Stack

### Frontend

- **React** — Component-based user interface.
- **TypeScript** — Static typing and improved maintainability.
- **Vite** — Frontend development server and build tooling.
- **CSS** — Application styling and responsive layouts.
- **Lucide React** — Interface icons.

### Backend

- **Python** — Backend programming language.
- **FastAPI** — REST API development.
- **SQLAlchemy** — Database interaction and ORM.
- **Alembic** — Database migration tooling.

### Database

- **PostgreSQL 16** — Relational database for storing application records.

### Development and Infrastructure

- **Docker** — Containerized development environment.
- **Docker Compose** — Multi-container application management.
- **Git and GitHub** — Version control and source management.

---

## System Architecture

AeroTrace follows a client-server architecture.

```text
                 AEROTRACE
                     |
          React + TypeScript Frontend
                     |
                Vite Server
                     |
                REST API
                     |
              FastAPI Backend
                     |
                SQLAlchemy
                     |
              PostgreSQL 16
                     |
              Persistent Data
```

### Frontend

The React application provides the user interface and communicates with the backend through HTTP requests.

### Backend

FastAPI handles:
- API requests and responses.
- Asset registration and retrieval.
- Installation and removal operations.
- Lifecycle event creation and retrieval.
- Traceability data aggregation.
- Validation of application operations.

### Database

PostgreSQL stores structured records and relationships between aircraft, engines, components, installations, lifecycle events, and organisations.

---

## Database Overview

The application uses a relational database to maintain relationships between aviation assets and their lifecycle records.

The primary entities include:

| Entity | Description |
|---|---|
| Aircraft | Stores aircraft registration and identification details |
| Engines | Stores engine information and aircraft associations |
| Components | Stores component identification and status |
| Installations | Records component installation and removal history |
| Lifecycle Events | Stores component-related lifecycle activities |
| Organisations | Stores organisation details associated with lifecycle events |

### Important Relationships

- An aircraft can have multiple associated engines.
- An engine can have multiple installation records.
- An installation connects a component to an engine.
- A component can have multiple lifecycle events.
- Lifecycle events reference the organisations responsible for those activities.

These relationships allow the system to construct aircraft-level component traceability records.

---

## API Overview

The backend exposes RESTful API endpoints through FastAPI.

### Aircraft

| Method | Endpoint | Description |
|---|---|---|
| POST | `/aircraft` | Register an aircraft |
| GET | `/aircraft` | Retrieve aircraft records |
| GET | `/aircraft/{aircraft_id}` | Retrieve an individual aircraft |
| GET | `/aircraft/{aircraft_id}/traceability` | Retrieve aircraft traceability |

### Engines

| Method | Endpoint | Description |
|---|---|---|
| POST | `/engines` | Register an engine |
| GET | `/engines` | Retrieve engine records |
| GET | `/engines/{engine_id}` | Retrieve an individual engine |

### Components

| Method | Endpoint | Description |
|---|---|---|
| POST | `/components` | Register a component |
| GET | `/components` | Retrieve component records |
| GET | `/components/{component_id}` | Retrieve an individual component |
| PUT | `/components/{component_id}` | Update component information |

### Installations

| Method | Endpoint | Description |
|---|---|---|
| POST | `/installations` | Create an installation record |
| GET | `/installations` | Retrieve installation records |
| GET | `/installations/{installation_id}` | Retrieve an individual installation |
| POST | `/installations/{installation_id}/remove` | Remove an installed component |

### Lifecycle Events

| Method | Endpoint | Description |
|---|---|---|
| POST | `/lifecycle-events` | Create a lifecycle event |
| GET | `/lifecycle-events` | Retrieve lifecycle events |
| GET | `/lifecycle-events/{event_id}` | Retrieve an individual event |

### Organisations

| Method | Endpoint | Description |
|---|---|---|
| POST | `/organisations` | Register an organisation |
| GET | `/organisations` | Retrieve organisation records |

---

## Project Structure

The repository is organized into separate frontend and backend applications.

```text
aerotrace/
│
├── backend/
│   ├── app/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── routers/
│   │   └── ...
│   ├── alembic/
│   ├── requirements.txt
│   └── ...
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── App.tsx
│   │   ├── App.css
│   │   ├── Home.tsx
│   │   ├── Home.css
│   │   ├── LifecycleEvents.tsx
│   │   ├── Traceability.tsx
│   │   ├── Settings.tsx
│   │   ├── Settings.css
│   │   ├── main.tsx
│   │   └── index.css
│   ├── package.json
│   └── vite.config.ts
│
├── data/
├── docs/
├── docker-compose.yml
├── .env
├── .gitignore
└── README.md
```

*Note: This is a representative project structure. Additional backend modules and configuration files may be present.*

---

## Getting Started

Follow these instructions to run AeroTrace locally.

### Prerequisites

Ensure the following are installed:

- Python 3.10 or later
- Node.js 22 or later
- npm
- Docker Desktop
- Git

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd aerotrace
```

### 2. Configure Environment Variables

Create a `.env` file in the project root.

Example configuration:

```env
POSTGRES_DB=aerotrace
POSTGRES_USER=aerotrace
POSTGRES_PASSWORD=your_secure_password
```

Use your own secure database password. Do not commit `.env` files or credentials to GitHub.

### 3. Start the Database and Backend

From the project root, run:

```bash
docker compose up --build -d
```

This starts the services defined in Docker Compose.

The PostgreSQL database is exposed on port `5432`, and the FastAPI backend is exposed on port `8000` in the current development configuration.

### 4. Set Up the Frontend

Open a terminal:

```bash
cd frontend
npm install
```

### 5. Start the Frontend

```bash
npm run dev
```

Open the application in your browser:

```text
http://localhost:5173
```

---

## Running the Application

The development environment uses the following local endpoints:

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:8000 |
| FastAPI Swagger UI | http://localhost:8000/docs |
| PostgreSQL | localhost:5432 |

The frontend communicates with the backend through the `/api` proxy configured in Vite.

### Useful Frontend Commands

Run the development server:

```bash
npm run dev
```

Run ESLint:

```bash
npm run lint
```

Generate a production build:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

### Docker Commands

Start services:

```bash
docker compose up -d
```

Rebuild and start:

```bash
docker compose up --build -d
```

View running containers:

```bash
docker compose ps
```

View service logs:

```bash
docker compose logs -f
```

Stop services:

```bash
docker compose down
```

---

## Future Enhancements

Potential areas for further development include:

- Role-based access control and user authentication.
- Organisation-specific permissions and access management.
- Advanced component search and filtering.
- Maintenance scheduling and reminders.
- Digital component logbooks.
- Document and certification management.
- Audit trails and activity tracking.
- Advanced reporting and analytics.
- Data export functionality.
- QR code-based component identification.
- Improved validation and traceability reporting.
- Automated testing and deployment pipelines.

These enhancements can extend AeroTrace into a more comprehensive aviation asset lifecycle management platform.

---

## Contributing

Contributions, suggestions, and feature requests are welcome.

To contribute:

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Test the application.
5. Commit your changes.
6. Open a pull request.

```bash
git checkout -b feature/your-feature-name
git add .
git commit -m "Add: describe your changes"
git push origin feature/your-feature-name
```

---

## License

A license has not yet been specified. Add a suitable open-source or proprietary license before redistributing the project.

---

## About AeroTrace

**AeroTrace — Connecting Aviation Assets Through Their Lifecycle.**

A centralized platform for managing aircraft, engines, components, installations, lifecycle records, and traceability.

Built with React, TypeScript, FastAPI, PostgreSQL, and Docker.