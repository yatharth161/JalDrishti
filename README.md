# JalDrishti – Community Water Issue Mapper

A civic-tech web platform where residents report local water issues (leakage, contamination, shortage, flooding) with photos and GPS coordinates, while municipal admins triage complaints and publish ward-level progress transparently.

For production architecture, environment variables, hosting setup, staging checks, and rollback steps, see [DEPLOYMENT.md](./DEPLOYMENT.md).

> **Current Status:** Implementation Steps 1–9 are complete, including the citizen and admin workflows, backend APIs, and static frontend. Step 10 production preparation is documented in [DEPLOYMENT.md](./DEPLOYMENT.md); the application has not been deployed, and production deployment and real staging verification (including Atlas and Cloudinary) are still pending.

---

## Project Overview & Objectives

Communities often lack a single transparent view of local water infrastructure problems, leading to duplicate complaints and slow follow-up. JalDrishti aims to provide:

- **Transparency**: Publicly readable issue listings, live map, and ward-level statistics (without exposing private citizen details).
- **Traceability**: Unique ticket IDs (`JD-YYMMDD-XXXX`), append-only status timelines, and public resolution notes.
- **Faster Resolution**: Automated ward assignment, nearby duplicate warnings, severity prioritization, and admin triage tools.

---

## Implemented Application Features

- **Citizen Portal**: Registration and login, issue reporting, report history and details, status history, and profile management.
- **Admin Workspace**: Complaint management, status updates, user management, dashboard overview, and live complaint map with filters and nearby search.
- **Analytics**: Public summary, category/severity/status breakdowns, ward statistics, and monthly trends.
- **Image handling**: Cloudinary upload integration with server-side validation of uploaded image metadata. Real production uploads have not been verified.

---

## Technology Stack

| Layer               | Implemented stack                                                                                            | Deployment status                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| **Frontend**        | Static HTML, CSS, Bootstrap 5, and vanilla JavaScript                                                        | Static hosting configuration documented; not deployed       |
| **Backend**         | Node.js (ES modules), Express, Mongoose, Zod, JWT cookies, Helmet, rate limiting, and Cloudinary integration | Production configuration documented; not deployed           |
| **Tooling & tests** | ESLint, Prettier, Node.js test runner, and isolated MongoDB-memory tests                                     | Local checks available; staging verification pending        |
| **Hosting**         | Netlify-compatible static frontend and Render-compatible API with MongoDB Atlas                              | Deployment and real Atlas/Cloudinary staging remain pending |

---

## Project Folder Structure

```text
jaldrishti/
├─ client/                  # Static frontend served by Express in dev (Netlify in prod)
│  ├─ admin/                # Admin workspace pages (index.html)
│  ├─ assets/
│  │  ├─ css/               # tokens.css, base.css, layout.css, components.css, pages.css
│  │  └─ img/               # SVG logo and favicon
│  ├─ js/
│  │  ├─ core/              # API configuration, auth state, API client, and route guards
│  │  ├─ services/          # API service modules
│  │  ├─ ui/                # Shared navigation, sidebar, badges, and toast UI
│  │  ├─ pages/             # Citizen, admin, analytics, and map page modules
│  │  └─ utils/             # dom.js, format.js, constants.js
│  ├─ _headers              # Netlify security & CSP headers
│  ├─ _redirects            # Netlify /api/* proxy rewrite rules
│  ├─ index.html            # Public landing page
│  ├─ style-guide.html      # Design tokens & UI primitives showcase
│  └─ 404.html              # Fallback 404 page
├─ server/
│  ├─ src/
│  │  ├─ config/            # Environment and database configuration
│  │  ├─ controllers/       # API route controllers
│  │  ├─ middleware/        # Authentication, authorization, validation, and error handling
│  │  ├─ models/            # Mongoose schemas
│  │  ├─ routes/            # Health checks and versioned API routes
│  │  ├─ services/          # Business logic, analytics, and integrations
│  │  ├─ utils/             # AppError.js, asyncHandler.js, constants.js
│  │  ├─ validators/        # Zod request schemas
│  │  ├─ app.js             # Express app configuration
│  │  └─ server.js          # HTTP server entrypoint
│  ├─ scripts/              # Admin, ward, and development data seed scripts
│  ├─ tests/                # Node.js test-runner API and integration tests
│  ├─ .env.example          # Environment variable template
│  └─ package.json
├─ .github/workflows/ci.yml # Lint, format check, and server smoke check
├─ DESIGN.md                # UI/UX token & layout reference
├─ PROJECT_PLAN.md          # Full technical specification
└─ package.json             # Monorepo workspace root scripts & lint/format devDependencies
```

---

## Prerequisites & Installation

- **Node.js** 20 LTS or newer (verified on Node.js 26)
- **npm** 10 or newer

1. **Install dependencies** from the repository root (`jaldrishti/`):

   ```bash
   npm install
   ```

2. **Create `server/.env` from `server/.env.example`**:

   On macOS / Linux / Git Bash:

   ```bash
   cp server/.env.example server/.env
   ```

   On Windows PowerShell:

   ```powershell
   Copy-Item server\.env.example server\.env
   ```

3. **Set local development values in `server/.env`**:

   ```env
   NODE_ENV=development
   PORT=5000
   CLIENT_ORIGIN=http://localhost:5000
   COOKIE_SECURE=false
   ```

---

## Environment Variables (`server/.env.example`)

| Variable                | Description                                                |
| ----------------------- | ---------------------------------------------------------- |
| `NODE_ENV`              | `development`, `test`, or `production`                     |
| `PORT`                  | HTTP port for Express server (default `5000`)              |
| `CLIENT_ORIGIN`         | Allowed client origin URL                                  |
| `COOKIE_SECURE`         | Set `true` in HTTPS production environments                |
| `MONGODB_URI`           | MongoDB connection string                                  |
| `JWT_SECRET`            | Signing secret for JWT cookies                             |
| `JWT_EXPIRES_IN`        | JWT expiration window (e.g. `24h`)                         |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name for image uploads                    |
| `CLOUDINARY_API_KEY`    | Cloudinary API key                                         |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret (server-side only)                   |
| `ADMIN_EMAIL`           | Optional admin seed account email                          |
| `ADMIN_PASSWORD`        | Optional admin seed account password                       |
| `CITY_BBOX`             | Optional pilot city bounding box (`west,south,east,north`) |

---

## Running & Development Commands

Run all commands from the repository root:

| Command                | Description                                                                    |
| ---------------------- | ------------------------------------------------------------------------------ |
| `npm run dev`          | Start the Express server with `nodemon` auto-reload on `http://localhost:5000` |
| `npm start`            | Start the Express server directly with `node`                                  |
| `npm run lint`         | Run ESLint across `server/src` and `client/js`                                 |
| `npm run lint:fix`     | Auto-fix fixable ESLint issues                                                 |
| `npm run format`       | Format JS, CSS, and HTML files with Prettier                                   |
| `npm run format:check` | Check code formatting with Prettier                                            |

---

## Selected Application Routes

| Method & Path           | Type       | Description                                                                            |
| ----------------------- | ---------- | -------------------------------------------------------------------------------------- |
| `GET /healthz`          | API (JSON) | Liveness check returning service status, environment, uptime, and timestamp            |
| `GET /readyz`           | API (JSON) | Readiness check; returns HTTP 503 when the database is disconnected                    |
| `GET /api/v1/healthz`   | API (JSON) | Versioned liveness alias for `/api/*` proxy routing                                    |
| `GET /api/v1`           | API (JSON) | Base API status endpoint                                                               |
| `GET /` (`index.html`)  | Frontend   | Public landing page with responsive navigation and service status                      |
| `GET /style-guide.html` | Frontend   | Design system showcase (colors, typography, badges, buttons, KPI/empty states, toasts) |
| `GET /admin/index.html` | Frontend   | Admin workspace shell with responsive fixed/offcanvas sidebar (`992px` breakpoint)     |
| `GET /*` (unmatched)    | Fallback   | Serves `404.html` for HTML routes or JSON `404 NOT_FOUND` envelope for `/api/*`        |

---

## Implementation and Deployment Status

| Work area                          | Status                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Implementation Steps 1–9**       | **Completed** — core application, API, frontend integration, and end-to-end testing                                 |
| **Step 10 production preparation** | **Completed** — configuration checks and deployment instructions are documented in [DEPLOYMENT.md](./DEPLOYMENT.md) |
| **Production deployment**          | **Pending** — no hosting services have been deployed or published                                                   |
| **Real staging verification**      | **Pending** — Atlas connectivity, production cookie behavior, and real Cloudinary uploads have not been verified    |
