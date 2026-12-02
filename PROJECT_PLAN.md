# JalDrishti – Community Water Issue Mapper
### Technical Project Plan (v1.0) — PLAN ONLY, no implementation

Inspired by SIH1291 (Ministry of Jal Shakti). Target: student team, industry-grade practices, free-tier hosting.

---

## 0. Assumptions

| # | Assumption |
|---|-----------|
| A1 | One pilot city at launch; wards/areas are seed data in the `locations` collection and configurable. |
| A2 | Roles: `citizen` and `admin` only. Admin accounts are created by a seed script, never via public sign-up. |
| A3 | Map, issue list and statistics are **publicly readable**. Reporting, comments, upvotes and "My Reports" need login. |
| A4 | Reporter identity is never exposed publicly (shown as initials / "Citizen"). |
| A5 | Languages: English UI at launch. Hindi/Marathi is a stretch goal (see §3.2). |
| A6 | Analytics use the `Asia/Kolkata` time zone. |
| A7 | Expected load: hundreds of users, a few thousand issues. Design for correctness, not for scale beyond free tiers. |

---

## 1. Stack Compatibility Review (read before architecture)

| Conflict / issue | Finding | Decision |
|---|---|---|
| **Recharts vs vanilla JS** | Recharts is a React component library; it cannot run in a plain HTML/JS frontend. React is not to be introduced silently. | **Use Chart.js 4** (framework-agnostic, canvas, bar/doughnut/line, responsive, loaded via CDN). Same chart types, no build step, no React. |
| **Bootstrap 5 + Tailwind** | Tailwind's preflight reset clashes with Bootstrap Reboot, class names overlap (`.container`, `.collapse`, `.table`, `.badge`), and production Tailwind needs a build step. | **Do not use Tailwind.** Bootstrap 5.3 + one custom CSS layer (CSS variables overriding `--bs-*`). Tailwind is "only when necessary"; it is not necessary. |
| **Watermelon UI** | Watermelon UI is a copy-paste component/dashboard library built on shadcn + Tailwind (React ecosystem). It cannot be dropped into this stack. | Use as **visual reference only** (dashboard blocks, stat cards, tables, sidebar density, spacing, radius, shadow). Re-implement the patterns with Bootstrap + custom CSS. |
| **Impeccable** | A design skill/command set for AI coding agents (e.g. `/impeccable shape`, `audit`, `polish`, `critique`), not a runtime library. | Install in the coding agent. Use `shape` before building each page, `audit` + `polish` in Phase 8. Generate its design-context file (DESIGN.md) once tokens exist (end of Phase 1). |
| **bcrypt** | Native module; occasionally fails to build on some hosts. | Keep `bcrypt`. Fallback only if install fails: `bcryptjs` (API-compatible). |
| **Render free filesystem is ephemeral** | Uploaded files on disk are lost on restart/redeploy. | Images never touch the server disk; **direct signed upload to Cloudinary** (§5.6). |
| **Render cold starts** | Free web service sleeps after 15 min idle; wake-up ≈ 1 min. | Keep-alive ping + "server waking up" UX in Axios layer (§5.9, §12). |

---

## 2. Project Overview

Citizens report water problems (leakage, contamination, shortage, flooding) with photos, GPS location and severity. Everyone sees reports on a live map and public statistics. Admins triage, update status (Pending → In Progress → Resolved), and monitor ward-wise performance. Goal: transparency, traceability, faster resolution.

---

## 3. Features

### 3.1 Core (as specified)

| Module | Scope |
|---|---|
| **Citizen** | Register/login; report issue (category, severity, description, ≤3 images, auto/manual location); track status with timeline; personal history; edit/delete own report while `pending`. |
| **Live Map** | Leaflet + OSM; clustered markers; colour = severity, ring/opacity = status; filters (severity, status, category, ward); popup with summary → details page. |
| **Admin** | Secure login; all complaints table (search, filter, sort, paginate); status update with note; soft-delete; totals; ward-wise monitoring; resolved/unresolved tracking; user management. |
| **Analytics** | KPIs; pending vs resolved; category, severity, ward distribution; monthly trend; interactive charts + tables. |

### 3.2 Additional features (only high value / low complexity)

| Feature | Why | Cost |
|---|---|---|
| **"Me too" upvote** | Surfaces widespread problems; helps prioritisation. | 1 endpoint, 2 fields |
| **Nearby duplicate warning** | On report page, warn if same category within ~100 m (`$nearSphere`); offer upvote instead of duplicate. | 1 endpoint |
| **Status timeline** | Transparency; powered by `statusHistory`. | Already required |
| **Ward auto-assignment** | Server assigns ward from coordinates (polygon match, else nearest centroid). Enables ward analytics without user input. | Service function |
| **Admin CSV export** | Reporting for officials. | 1 endpoint |
| **Camera capture + client-side image compression** | Mobile-first reporting; protects Cloudinary/Atlas free quotas. | ~40 lines JS |
| **Resolution note (public)** | Closes the loop for citizens. | 1 field |
| **Public transparency stats** | Resolution rate and average resolution time on stats page. | Aggregation |

**Explicitly excluded:** WebSockets/real-time, email/SMS, AI image classification, PWA offline mode, any frontend framework. **Stretch:** Hindi/Marathi via a JSON string table.

---

## 4. Pages

Access: **P** public, **C** citizen+, **A** admin only.

| # | Page | File | Access | Purpose & functionality |
|---|---|---|---|---|
| 1 | Home | `index.html` | P | Hero + CTA (Report / View map), live KPI strip (total, resolved %, avg resolution time), category cards, "how it works", recent resolved issues, footer. |
| 2 | Login | `login.html` | P | Email + password, inline validation, `?next=` redirect, error states. |
| 3 | Register | `register.html` | P | Name, email, password (strength hint), optional phone/ward. Auto-login on success. |
| 4 | Problem Overview | `issues.html` | P | Searchable, filterable, paginated card/list view of all issues; category explainer chips; sort (newest, most upvoted); skeleton + empty states. |
| 5 | Report Issue | `report.html` | C | Stepper form: (1) category + severity (2) location – "Use my location" or drag pin on mini-map, address autofill (3) description + photos (4) review & submit. Duplicate-nearby warning. |
| 6 | Live Map | `map.html` | P | Full-height map, filter panel (drawer on mobile), clusters, legend, popup → details; "locate me"; URL query reflects filters. |
| 7 | Issue Details | `issue.html?id=` | P (comment/upvote: C) | Gallery, badges, ticket ID, mini-map, status timeline, resolution note, comments, upvote. |
| 8 | My Reports | `my-reports.html` | C | Own issues with status tabs, search, edit/delete while pending, timeline link. |
| 9 | Statistics | `stats.html` | P | KPI cards; category doughnut; severity bar; status split; ward bar + table; monthly trend line; date-range filter. |
| 10 | Admin Dashboard | `admin/index.html` | A | KPIs, recent complaints, ward-wise table, unresolved aging (>7 days), mini charts, quick actions. |
| 11 | Manage Complaints | `admin/complaints.html` | A | Data table: search, filters, sort, pagination; row drawer with details + status change (note) + soft-delete; CSV export. |
| 12 | User Management | `admin/users.html` | A | List/search users, activate/deactivate, change role, see report counts. |
| 13 | Profile | `profile.html` | C | Edit name/phone/ward, change password, own stats, logout. |

Shared: 404 page, global toast area, navbar (public/citizen), sidebar layout (admin).

---

## 5. Technical Architecture

### 5.1 System architecture

```mermaid
flowchart LR
  subgraph Client["Browser: HTML + Bootstrap 5 + Vanilla JS (ES modules)"]
    UI["Pages and UI modules"]
    LF["Leaflet + markercluster"]
    CH["Chart.js"]
    AX["Axios client"]
  end
  subgraph Netlify["Netlify (static hosting)"]
    ST["Static files"]
    PX["/api/* proxy rewrite"]
  end
  subgraph Render["Render: Express API"]
    MW["helmet, rate-limit, auth, zod validation"]
    RT["Routes > Controllers > Services"]
  end
  DB[("MongoDB Atlas<br/>2dsphere + aggregation")]
  CL["Cloudinary<br/>signed upload + CDN"]
  OSM["OpenStreetMap tiles"]
  NOM["Nominatim reverse geocoding"]

  UI --> ST
  AX --> PX --> MW --> RT --> DB
  UI -- "direct signed upload" --> CL
  RT -- "signature only" --> AX
  LF --> OSM
  UI -.-> NOM
  UI --> LF
  UI --> CH
```

**Same-origin design:** Netlify proxies `/api/*` to Render, so the browser sees one origin → **httpOnly SameSite=Lax cookie** works, **no CORS** needed. In local dev, Express also serves `client/` statically for the same effect.

### 5.2 Frontend architecture

| Aspect | Decision |
|---|---|
| Type | Multi-page static site (one HTML per page), **no bundler**, native ES modules. |
| Libraries (CDN, pinned versions + SRI) | Bootstrap 5.3.x, Bootstrap Icons, Leaflet 1.9.x, Leaflet.markercluster 1.5.x, Chart.js 4.x, Axios 1.x. |
| Layers | `core/` (api client, auth state, route guard) → `services/` (one file per API resource) → `pages/` (one controller per page) → `ui/` (reusable components: toast, skeleton, badge, table, navbar, sidebar, chart helpers, map helpers). |
| State | Minimal: current user cached in memory (from `GET /auth/me`), filters in URL query string. No store library. |
| Rendering | Template-literal render functions; **all user content inserted via `textContent` or an `escapeHtml()` helper** — never raw `innerHTML` with user data. |
| Route guard | `guard.js` called at top of protected pages: fetch `/auth/me`; redirect to `login.html?next=` or `403`. Server remains the real authority. |
| Axios | Single instance, `baseURL: '/api/v1'`, 60 s timeout, interceptors (§5.9). |

### 5.3 Backend architecture

Layered Express app (ESM or CJS — pick one, keep consistent):

`route → middleware (auth, role, validate) → controller (HTTP only) → service (business logic, DB) → model (Mongoose)`

| Concern | Choice |
|---|---|
| Validation | **Zod** schemas per route (body, query, params); strict objects (blocks Mongo operator injection). |
| Errors | `AppError(status, code, message, details)` + `asyncHandler` wrapper + one central error middleware. |
| Response envelope | Success `{ success: true, data, meta? }`; failure `{ success: false, error: { code, message, details? } }`. |
| Versioning | All routes under `/api/v1`. |
| Logging | `morgan` (dev: `dev`, prod: `combined`); no secrets/PII in logs. |
| Config | `config/env.js` validates env vars at boot (fail fast). |
| Dependencies | express, mongoose, jsonwebtoken, bcrypt, cookie-parser, helmet, express-rate-limit, zod, cloudinary, dotenv, morgan. Dev: nodemon, jest, supertest, mongodb-memory-server, eslint, prettier. |

### 5.4 Authentication & authorization

| Step | Detail |
|---|---|
| Register | Zod-validate → lowercase email → uniqueness check → `bcrypt` (cost 12) → create `citizen` → issue JWT. |
| Login | Find by email (select `passwordHash`) → compare → reject inactive users → issue JWT → update `lastLoginAt`. Generic "Invalid credentials" message. |
| Token | JWT HS256, payload `{ sub, role }`, **expiry 24 h**, no refresh token (keep simple; re-login on expiry). |
| Transport | `Set-Cookie: token; HttpOnly; Secure (prod); SameSite=Lax; Path=/`. Logout clears cookie. |
| Per request | `requireAuth` verifies JWT **and loads the user** (checks `isActive`, current role) → `req.user`. `requireRole('admin')` guards admin routes. |
| Ownership | Service layer checks `issue.reporterId === req.user.id` for edit/delete; admin may override. |
| CSRF | SameSite=Lax + JSON-only mutations + `Origin` header check middleware. |
| Admin bootstrap | `npm run seed:admin` using `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars. |
| Rate limits | Auth endpoints 10 req / 15 min / IP; issue creation 10 / hour / user; global 300 / 15 min / IP. |

### 5.5 Image upload workflow (signed direct upload)

1. User picks/captures ≤3 images (JPEG/PNG/WebP). Client validates type, **compresses to ≤1600 px / ~1.5 MB** via canvas.
2. Client calls `GET /api/v1/uploads/signature` (auth required, rate-limited) → server returns `{ timestamp, signature, apiKey, cloudName, folder }` signed with fixed params (folder `jaldrishti/issues`, allowed formats, max file size).
3. Client uploads each file directly to Cloudinary with Axios (progress bar per file).
4. Client submits issue with `images: [{ url, publicId, width, height }]`.
5. Server validates URLs start with `https://res.cloudinary.com/<cloud_name>/` and `publicId` starts with the folder; stores references only.
6. On issue delete (hard or soft by admin), server deletes Cloudinary assets via Admin API (best-effort). Orphaned uploads from abandoned forms are tolerated (monitor quota).

Benefits: no multipart handling on Render, no disk use, no proxy body-size problems, less server load.

### 5.6 Geospatial strategy

| Item | Decision |
|---|---|
| Storage | GeoJSON `Point` as `[longitude, latitude]` (note order) in `issues.location`. |
| Index | `2dsphere` on `issues.location`; `2dsphere` on `locations.centroid` and `locations.boundary`. |
| Map viewport query | `location: { $geoWithin: { $box: [[w,s],[e,n]] } }` + filters; limit 500; projection of lightweight fields only. |
| Nearby/duplicates | `$nearSphere` with `$maxDistance: 100` (m), same category, status ≠ resolved. |
| Ward assignment | On create: `$geoIntersects` against `locations.boundary`; if no polygon matches, nearest centroid within 10 km via `$nearSphere`; else `wardId = null` ("Unassigned"). |
| Validation | lat ∈ [-90, 90], lng ∈ [-180, 180]; optional configurable bounding box for the pilot city to reject far-off points. |
| Reverse geocode | Client-side Nominatim call (debounced, ≤1 req/s, attribution shown); failure is non-blocking – user types address manually. |

### 5.7 Map integration architecture

| Item | Detail |
|---|---|
| Module | `ui/map.js` factory `createMap(el, opts)` reused by Live Map, Report (draggable pin), Issue Details (static marker). |
| Tiles | OSM standard tiles with attribution (`© OpenStreetMap contributors`). |
| Markers | `L.divIcon` SVG pins: **colour = severity** (low green, medium amber, high red); **resolved = faded + check glyph**, **in progress = ring**. Shape/glyph differences keep it colour-blind safe. |
| Clustering | `leaflet.markercluster` with chunked loading. |
| Data flow | `moveend` (debounced 300 ms) → `GET /issues/map?bbox&status&severity&category&ward` → GeoJSON FeatureCollection → diff/update layer group. |
| Popup | Thumbnail, title, category, severity chip, status badge, age, "View details" link. |
| Filters | Severity, status, category, ward; ward selection flies to centroid; state mirrored to URL query. |
| Geolocation | `navigator.geolocation` (HTTPS only) with permission-denied fallback to manual pin. |
| Legend | Always visible (collapsible on mobile). |

### 5.8 Analytics architecture

| Item | Detail |
|---|---|
| Computation | MongoDB aggregation pipelines (`$facet`, `$group`, `$dateTrunc` with `Asia/Kolkata`) – never computed in the browser. |
| Endpoints | `summary` (KPIs), `breakdown` (category/severity/status in one `$facet`), `wards`, `trends` (monthly reported vs resolved; missing months zero-filled server-side). |
| Response shape | Chart-ready `{ labels: [], series: [{ name, data: [] }] }`. |
| Caching | In-memory TTL cache (60 s) for public analytics; invalidated on status change (optional). |
| Indexes | `{status, createdAt}`, `{category, severity}`, `{wardId, status}`. |
| Frontend | `ui/charts.js` with shared theme (palette, fonts, grid, tooltip), destroy/recreate on resize/filter, skeleton → chart → empty state. Every chart paired with an accessible data table toggle. |
| KPIs | Total, Pending, In Progress, Resolved, Resolution rate, Avg resolution time, Aging >7 days (admin). |

### 5.9 Error handling & validation

| Layer | Strategy |
|---|---|
| Client form | HTML5 + Bootstrap validation states; inline messages; disable submit while pending. |
| API validation | Zod → 400 `VALIDATION_ERROR` with `details: [{ field, message }]`. |
| Codes | 400 validation · 401 unauthenticated · 403 forbidden · 404 not found · 409 conflict (duplicate email) · 422 invalid state transition · 429 rate-limited · 500 internal (generic message, logged). |
| Status transitions | Allowed: `pending→in_progress`, `in_progress→resolved`, `pending→resolved`, `resolved→in_progress` (reopen, note required). Others → 422. Resolve requires a note. |
| Mongoose | Map duplicate-key (11000) → 409; CastError → 400. |
| Axios interceptors | 401 → clear state + redirect to login (`next`); 403 → toast; 429 → "slow down" toast; 5xx → toast with retry; **network error/timeout → banner "Server is waking up (free hosting), retrying…" with automatic retry (max 3, backoff)**. |
| UI states | Every data view implements loading (skeleton), empty (illustration + CTA), error (message + retry). |

### 5.10 Security considerations

| Area | Measure |
|---|---|
| Passwords | bcrypt cost 12; min 8 chars with letter+digit; never returned (`select:false`). |
| Headers | `helmet` with explicit CSP: `script-src` self + jsDelivr/cdnjs; `img-src` self, `data:`, `res.cloudinary.com`, `*.tile.openstreetmap.org`; `connect-src` self, `api.cloudinary.com`, `nominatim.openstreetmap.org`. Mirror via Netlify `_headers`. |
| Injection | Zod strict schemas (no raw `req.query`/`req.body` in queries); Mongoose strict mode; escape output on client. |
| XSS | `textContent`/escape helper; SRI on CDN tags; CSP. |
| AuthZ | Server-side role + ownership checks on every protected route; admin routes isolated under `/admin`. |
| Abuse | Rate limits (§5.4); image count/size limits; comment length ≤500; per-user daily report cap (e.g. 20). |
| Privacy | Public endpoints omit email, phone, reporter ID; precise coordinates are of the problem site, not the home. |
| Secrets | `.env` git-ignored, `.env.example` committed; Cloudinary secret server-side only. |
| Transport | HTTPS only in prod; `Secure` cookies; `trust proxy` set for Render. |
| Hygiene | `npm audit` in CI; pin dependency versions; no unused packages. |

---

## 6. Database Design (MongoDB, Mongoose)

### 6.1 Relationships

```mermaid
erDiagram
  USERS ||--o{ ISSUES : reports
  USERS ||--o{ COMMENTS : writes
  USERS ||--o{ STATUS_HISTORY : changes
  LOCATIONS ||--o{ ISSUES : contains
  LOCATIONS ||--o{ USERS : "optional home ward"
  ISSUES ||--o{ COMMENTS : has
  ISSUES ||--o{ STATUS_HISTORY : logs
```

Referenced (not embedded) relations, except: `images[]` and `upvotedBy[]` are embedded in `issues` (bounded: ≤3 images; upvotes acceptable at project scale). `wardName` is denormalised on issues for fast analytics/lists.

### 6.2 Collections

**users**

| Field | Type | Notes |
|---|---|---|
| `name` | String | 2–60 |
| `email` | String | unique, lowercase, indexed |
| `passwordHash` | String | `select:false` |
| `role` | Enum | `citizen` (default) / `admin` |
| `phone` | String | optional, validated |
| `wardId` | ObjectId → locations | optional |
| `isActive` | Boolean | default true |
| `lastLoginAt` | Date | |
| `createdAt/updatedAt` | Date | timestamps |

**locations** (wards / areas)

| Field | Type | Notes |
|---|---|---|
| `name`, `code` | String | `code` unique (e.g. `W-07`) |
| `city` | String | |
| `centroid` | GeoJSON Point | 2dsphere |
| `boundary` | GeoJSON Polygon/MultiPolygon | optional, 2dsphere |
| `isActive` | Boolean | |

**issues**

| Field | Type | Notes |
|---|---|---|
| `ticketId` | String | unique, e.g. `JD-260412-A7K3` (date + random) |
| `title` | String | 5–100 |
| `category` | Enum | `leakage`, `contamination`, `shortage`, `flooding` |
| `severity` | Enum | `low`, `medium`, `high` |
| `status` | Enum | `pending` (default), `in_progress`, `resolved` |
| `description` | String | 10–1000 |
| `images` | [{ url, publicId, width, height }] | max 3 |
| `location` | { type:'Point', coordinates:[lng,lat] } | required, 2dsphere |
| `address` | String | ≤200, optional |
| `wardId` / `wardName` | ObjectId / String | auto-assigned |
| `reporterId` | ObjectId → users | required |
| `upvotedBy` / `upvoteCount` | [ObjectId] / Number | toggle |
| `resolutionNote` / `resolvedAt` | String / Date | set on resolve |
| `isDeleted` | Boolean | soft delete (default false) |
| `createdAt/updatedAt` | Date | |

**comments**: `issueId`, `authorId`, `body` (1–500), `isAdminReply` (derived from role at write time), `isDeleted`, timestamps.

**statusHistory**: `issueId`, `fromStatus` (null for creation), `toStatus`, `changedBy`, `note`, `createdAt` (append-only; no updates).

### 6.3 Indexes

| Collection | Index | Purpose |
|---|---|---|
| issues | `{ location: '2dsphere' }` | map bbox, nearby |
| issues | `{ isDeleted:1, status:1, severity:1, category:1, createdAt:-1 }` | filtered lists |
| issues | `{ reporterId:1, createdAt:-1 }` | My Reports |
| issues | `{ wardId:1, status:1 }` | ward analytics |
| issues | `{ ticketId:1 }` unique | lookup |
| users | `{ email:1 }` unique | login |
| comments | `{ issueId:1, createdAt:1 }` | thread |
| statusHistory | `{ issueId:1, createdAt:1 }` | timeline |
| locations | `{ code:1 }` unique; 2dsphere on `centroid`, `boundary` | ward assignment |

Status change = write to `issues` + insert into `statusHistory` inside one Mongo **transaction** (supported on Atlas free).

---

## 7. REST API (`/api/v1`)

Auth column: **—** public · **C** logged-in · **A** admin.

### Auth & profile
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/register` | — | Create citizen, set cookie |
| POST | `/auth/login` | — | Login, set cookie |
| POST | `/auth/logout` | C | Clear cookie |
| GET | `/auth/me` | C | Current user |
| PATCH | `/users/me` | C | Update name/phone/ward |
| PATCH | `/users/me/password` | C | Change password |

### Issues
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/issues` | — | Paginated list; query: `status, severity, category, ward, q, sort, page, limit(≤50)` |
| GET | `/issues/map` | — | GeoJSON for viewport; query: `bbox` + filters; max 500 |
| GET | `/issues/nearby` | C | Duplicate check: `lat, lng, category` |
| GET | `/issues/mine` | C | Own issues + filters |
| GET | `/issues/:id` | — | Details (+ timeline, resolution note) |
| POST | `/issues` | C | Create (creates first `statusHistory` row, assigns ward) |
| PATCH | `/issues/:id` | C | Owner edit while `pending` |
| DELETE | `/issues/:id` | C | Owner delete while `pending`, or admin; soft delete |
| POST | `/issues/:id/upvote` | C | Toggle "me too" |
| GET | `/issues/:id/timeline` | — | Status history |
| GET | `/issues/:id/comments` | — | List comments |
| POST | `/issues/:id/comments` | C | Add comment |
| DELETE | `/comments/:id` | C/A | Author or admin removes |

### Admin
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/admin/issues` | A | All issues incl. filters/search/sort/pagination |
| PATCH | `/admin/issues/:id/status` | A | Change status `{ status, note }` (transition rules, transaction) |
| GET | `/admin/issues/export` | A | CSV of filtered set |
| GET | `/admin/users` | A | List/search users |
| PATCH | `/admin/users/:id` | A | `{ role?, isActive? }` (cannot demote/deactivate self) |
| GET | `/admin/overview` | A | KPIs, aging, recent items, ward table |

### Analytics, reference, ops
| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/analytics/summary` | — | KPI totals, resolution rate, avg resolution time |
| GET | `/analytics/breakdown` | — | Category / severity / status distributions |
| GET | `/analytics/wards` | — | Per-ward totals, resolved, pending |
| GET | `/analytics/trends` | — | Monthly reported vs resolved (`months` ≤ 24) |
| GET | `/locations/wards` | — | Ward list for dropdowns/filters |
| GET | `/uploads/signature` | C | Cloudinary signed-upload params |
| GET | `/healthz` | — | Liveness (used by keep-alive ping) |

---

## 8. UI/UX Specification

**Direction:** calm, trustworthy civic-tech SaaS. Dense-but-airy dashboards, strong hierarchy, restrained colour, purposeful motion. Avoid: purple/blue gradient heroes, emoji icons, stock-template look, identical card grids everywhere.

| Token | Spec |
|---|---|
| Typography | **Plus Jakarta Sans** (400/500/600/700) via Google Fonts with system fallback; tabular numerals for KPIs; `ui-monospace` for ticket IDs. Scale: 12 / 14 / 16 / 18 / 24 / 32 / 44 px; headings tight line-height (1.15–1.25), body 1.5. |
| Colour (starting palette – refine in Phase 1) | Ink `#0B1F2A` · Primary lagoon teal `#0E7C86` · Primary-dark `#0A5C64` · Surface `#FFFFFF` · Canvas `#F5F8FA` · Border `#E2E8EE` · Muted text `#5B6B78`. Severity: low `#2E9E6B`, medium `#E0A100`, high `#D6453D`. Status: pending `#6B7A8C`, in-progress `#2F6FDE`, resolved `#2E9E6B`. All text/background pairs meet WCAG AA. |
| Spacing & shape | 4-px base scale; radius 10 px (cards), 8 px (inputs/buttons); soft layered shadows; 1-px borders over heavy shadows. |
| Layouts | Public/citizen: sticky top navbar, max-width 1200 px content. Admin: fixed left sidebar (offcanvas on <992 px), top bar with user menu. |
| Components | KPI card (value, delta, sparkline optional), data table (sticky header, sortable, row actions; collapses to stacked cards <768 px), filter bar, status badge, severity chip, stepper form, timeline, drawer, toast, skeleton, empty state, confirm modal. |
| Charts | Shared palette & typography, rounded bars, light grid, direct tooltips, legends only where needed, accessible table fallback. |
| Motion | 150–250 ms ease-out for hover/focus/drawer/toast; skeleton shimmer; chart entry animation once; **honour `prefers-reduced-motion`**. |
| Responsive | Breakpoints 360 / 768 / 992 / 1280. Map filters become bottom sheet on mobile; report form single column with sticky action bar. |
| Accessibility | Visible focus rings, labelled inputs, `aria-live` toasts, keyboard-operable map controls/filters, alt text on uploads, min 44-px touch targets. |
| Implementation | `tokens.css` (CSS variables + Bootstrap `--bs-*` overrides) → `base.css` → `layout.css` → `components.css` → `pages.css`. No inline styles; no `!important` except to defeat Bootstrap specificity (documented). |

---

## 9. Folder Structure

```
jaldrishti/
├─ client/                         # static frontend (served by Netlify; by Express in dev)
│  ├─ index.html  login.html  register.html  issues.html  report.html
│  ├─ map.html  issue.html  my-reports.html  stats.html  profile.html  404.html
│  ├─ admin/  index.html  complaints.html  users.html
│  ├─ assets/
│  │  ├─ css/  tokens.css  base.css  layout.css  components.css  pages.css
│  │  └─ img/  (logo, empty-state SVGs, favicon)
│  ├─ js/
│  │  ├─ core/      api.js (Axios instance + interceptors), auth.js, guard.js, config.js
│  │  ├─ services/  auth.js  issues.js  admin.js  analytics.js  uploads.js  locations.js
│  │  ├─ ui/        toast.js  skeleton.js  table.js  badges.js  navbar.js  sidebar.js
│  │  │             map.js  charts.js  stepper.js  drawer.js  image-picker.js
│  │  ├─ pages/     home.js  login.js  register.js  issues.js  report.js  map.js
│  │  │             issue.js  my-reports.js  stats.js  profile.js  admin-*.js
│  │  └─ utils/     dom.js (escapeHtml, qs)  format.js (dates, numbers)  constants.js
│  ├─ _redirects  (/api/* → Render URL, status 200)
│  └─ _headers    (CSP and security headers)
├─ server/
│  ├─ src/
│  │  ├─ app.js            # express app: middleware, routes, error handler
│  │  ├─ server.js         # connect DB, listen
│  │  ├─ config/           env.js  db.js  cloudinary.js
│  │  ├─ models/           User.js  Issue.js  Location.js  Comment.js  StatusHistory.js
│  │  ├─ routes/           index.js  auth.routes.js  issue.routes.js  admin.routes.js
│  │  │                    analytics.routes.js  upload.routes.js  location.routes.js
│  │  ├─ controllers/      one per route file (thin HTTP layer)
│  │  ├─ services/         auth  issue  ward  analytics  upload  export  (business logic)
│  │  ├─ middleware/       auth.js  role.js  validate.js  rateLimit.js  error.js  origin.js
│  │  ├─ validators/       zod schemas per resource
│  │  └─ utils/            AppError.js  asyncHandler.js  ticketId.js  cache.js  constants.js
│  ├─ scripts/             seed-admin.js  seed-wards.js  seed-demo.js
│  ├─ tests/               auth.test.js  issues.test.js  rbac.test.js  geo.test.js  analytics.test.js
│  ├─ .env.example
│  └─ package.json
├─ .github/workflows/ci.yml        # lint + test on PR
├─ .eslintrc / .prettierrc / .editorconfig / .gitignore
├─ PROJECT_PLAN.md
└─ README.md                       # setup, env vars, scripts, deployment
```

| Location | Responsibility |
|---|---|
| `client/js/core` | Cross-cutting client plumbing (HTTP, auth state, guards). |
| `client/js/services` | The only place that knows API URLs; pages never call Axios directly. |
| `client/js/ui` | Reusable, page-agnostic components (map, charts, table…). |
| `client/js/pages` | One controller per HTML page: wire DOM ↔ services ↔ ui. |
| `server/controllers` | Parse request, call service, shape response. No DB logic. |
| `server/services` | Business rules, transactions, aggregations, ward assignment. |
| `server/validators` | Single source of input truth; reused in tests. |
| `server/scripts` | Seeding admin, wards, demo data (demo data for presentations). |

**Environment variables** (`server/.env.example`): `NODE_ENV, PORT, MONGODB_URI, JWT_SECRET, JWT_EXPIRES_IN, COOKIE_SECURE, CLIENT_ORIGIN, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD (seed only), CITY_BBOX (optional)`.

---

## 10. Development Roadmap

Estimates assume a part-time student team; total ≈ 7–8 weeks. After Phase 2's API contract is fixed, frontend and backend can proceed in parallel (frontend against mock JSON).

**Phase 1 – Project setup & configuration (≈2 d)**
- **Tasks:** monorepo, Git branching (feature branches + PR review, conventional commits), ESLint/Prettier, `.env` handling, `tokens.css` + base layout, Bootstrap/CDN setup, CI skeleton, install Impeccable & generate design context.
- **Output:** running Express hello route; static client served; design tokens and shell (navbar/sidebar).
- **Depends on:** none.
- **Done when:** `npm run dev` serves client + `/healthz`; CI passes; style guide page renders tokens.

**Phase 2 – Database design & backend setup (≈3 d)**
- **Tasks:** Atlas cluster, Mongoose models + indexes, env validation, error/validation middleware, response envelope, seed scripts (admin, wards), finalise API contract (this document §7).
- **Output:** models, seeded DB, middleware stack, API contract frozen.
- **Depends on:** Phase 1.
- **Done when:** seeds run idempotently; indexes visible in Atlas; invalid requests return standard error envelope.

**Phase 3 – Authentication & user management (≈4 d)**
- **Tasks:** register/login/logout/me, cookie JWT, `requireAuth`/`requireRole`, rate limits, profile + password change, admin user list/role/deactivate; login/register/profile pages, route guard.
- **Output:** working auth end-to-end.
- **Depends on:** Phase 2.
- **Done when:** RBAC tests pass (citizen blocked from admin routes; deactivated user locked out); pages handle all error states.

**Phase 4 – Issue reporting & image uploads (≈5 d)**
- **Tasks:** signature endpoint, image picker + compression, create/list/detail/mine/edit/delete endpoints, ward assignment service, statusHistory on create, nearby-duplicate check, report stepper, My Reports, Problem Overview, Issue Details (timeline, comments, upvote).
- **Output:** a citizen can report with photos and track it.
- **Depends on:** Phases 2–3; Cloudinary account.
- **Done when:** report with 3 images persists; ward auto-assigned; ownership rules enforced; works on a real phone (camera + GPS).

**Phase 5 – Interactive map integration (≈4 d)**
- **Tasks:** `map.js` factory, viewport endpoint, clustering, severity/status marker design, filters + URL state, popups, locate-me, draggable pin reuse on report page, legend.
- **Output:** Live Map page + reusable map module.
- **Depends on:** Phase 4.
- **Done when:** 500 markers pan smoothly; filters update markers and URL; mobile bottom-sheet filters work.

**Phase 6 – Admin dashboard & complaint management (≈5 d)**
- **Tasks:** admin overview endpoint, complaints table (search/filter/sort/paginate), status change with note + transition rules + transaction, soft delete, CSV export, ward table, aging list, sidebar layout.
- **Output:** admin can triage end-to-end.
- **Depends on:** Phases 3–4.
- **Done when:** invalid transitions return 422; every change appears in timeline; CSV matches filters.

**Phase 7 – Analytics & charts (≈4 d)**
- **Tasks:** four aggregation endpoints + cache, `charts.js` theme, stats page (KPIs, doughnut, bars, line, ward table, date range), mini charts on admin dashboard and home KPIs.
- **Output:** public statistics page + admin charts.
- **Depends on:** Phases 4 and 6 (needs data; use `seed-demo.js`).
- **Done when:** numbers reconcile with raw counts; charts resize; empty and error states handled.

**Phase 8 – Frontend integration & UI polishing (≈6 d)**
- **Tasks:** home page, 404, consistent states everywhere, responsive pass (360/768/992/1280), motion polish, a11y pass (contrast, focus, keyboard), Impeccable `critique` → `audit` → `polish`, cold-start banner, favicon/meta tags.
- **Output:** cohesive, production-quality UI.
- **Depends on:** Phases 3–7.
- **Done when:** Lighthouse ≥ 90 Performance/Accessibility/Best Practices on key pages; no visual inconsistencies in review; every view has loading/empty/error states.

**Phase 9 – Testing & bug fixing (≈4 d)**
- **Tasks:** Jest + Supertest (auth, RBAC, issues, geo queries, analytics) with `mongodb-memory-server`; manual test matrix (roles × pages × devices); security checks (CSP, rate limits, injection attempts, IDOR on issue edit/delete); `npm audit`; load sanity (100 concurrent reads).
- **Output:** test report, bug list closed.
- **Depends on:** Phase 8.
- **Done when:** ≥70 % coverage on services/middleware; zero open critical/high bugs; CI green.

**Phase 10 – Deployment (≈2 d)**
- **Tasks:** Atlas network access + prod DB user, Render service (env vars, health check), Netlify site (`_redirects`, `_headers`), keep-alive ping, seed prod admin + wards, smoke test, README, demo data + demo script.
- **Output:** public URL.
- **Depends on:** Phase 9.
- **Done when:** full citizen→admin flow works on production URLs over HTTPS from a phone.

---

## 11. Quality Practices (industry-level, low overhead)

| Practice | Detail |
|---|---|
| Git | `main` protected; feature branches; PR + 1 review; conventional commits. |
| CI | GitHub Actions (free): install, lint, test on every PR. |
| Code style | ESLint + Prettier + EditorConfig. |
| Docs | README (setup/deploy), `.env.example`, this plan; optional OpenAPI later (not now). |
| Testing | API tests for every route group; manual UI matrix for pages. |
| Definition of done | Validated input, authz checked, loading/empty/error states, responsive, no console errors, tests added. |

---

## 12. Free Services & Deployment

| Layer | Recommended (free) | Notes / alternatives |
|---|---|---|
| Frontend | **Netlify** static hosting (supports `/api/*` proxy rewrite) | Alternatives: Cloudflare Pages, GitHub Pages (these lack the simple proxy → would need cross-origin cookies/CORS). |
| Backend | **Render** free web service (Node) | Alternatives: Railway/Fly.io (credit-limited, not recommended). |
| Database | **MongoDB Atlas Free cluster** | Single shared free tier. |
| Image storage | **Cloudinary Free** | Signed direct uploads. |
| Maps | OSM tiles + Leaflet | Follow tile usage policy; attribution required; no bulk prefetching. |
| Geocoding | Nominatim public API | ≤1 req/s, debounce, attribution; optional feature. |
| Uptime/keep-alive | UptimeRobot or cron-job.org → `GET /healthz` every ~10 min | Check provider terms; also useful as downtime alerting. |
| CI | GitHub Actions | Free for public repos / included minutes for private. |

### Free-tier limitations that affect this project (verified against provider docs at time of writing — recheck before deployment)

| Service | Limitation | Mitigation |
|---|---|---|
| **Render** | Free web service spins down after 15 min idle; wake-up ≈ 1 min; ~750 free instance hours/month; filesystem is ephemeral; free instances can restart anytime; no persistent disk. | Keep-alive ping; cold-start UX; no local file storage; warm the service before demos. |
| **MongoDB Atlas Free** | 0.5 GB storage; ~100 ops/sec cap; rolling 7-day data-transfer limit; ~500 connection cap; no autoscaling; limited metrics/logs. | Lean documents, projection on list/map queries, cap result sizes, single shared Mongoose connection, cache public analytics. |
| **Cloudinary Free** | 25 credits/month shared across storage, bandwidth and transformations (1 credit ≈ 1 GB storage or 1 GB bandwidth or 1,000 transformations), rolling 30-day window; per-file size cap on free plan (≈10 MB, verify). | Client-side compression (≤1.5 MB), ≤3 images per issue, deliver with `f_auto,q_auto` and fixed thumbnail sizes, delete assets on issue removal. |
| **OSM / Nominatim** | Fair-use policies, no SLA. | Attribution, debounce, graceful fallback to manual address. |
| **Netlify / CI** | Monthly bandwidth/build-minute caps. | Static assets are small; cache headers; CI only on PRs. |

Deployment checklist: set all env vars → Atlas IP allow-list (Render uses dynamic IPs; free tier typically requires `0.0.0.0/0` with strong DB credentials) → seed admin/wards → deploy API → set Netlify `_redirects` to the Render URL → verify cookies (Secure, SameSite) and CSP in browser → smoke test.

---

## 13. Final Summary

### 13.1 Finalised technology decisions

| Area | Decision |
|---|---|
| Frontend | HTML5, CSS3, **Bootstrap 5.3**, vanilla JS (ES modules), multi-page, no bundler |
| Styling | Bootstrap + custom CSS variables layer. **No Tailwind.** |
| Charts | **Chart.js 4** (replaces Recharts) |
| Maps | Leaflet 1.9 + markercluster + OpenStreetMap tiles; Nominatim for optional reverse geocoding |
| HTTP | Axios 1.x (single instance, interceptors) |
| Backend | Node.js (LTS) + Express, layered (routes → controllers → services → models) |
| Validation | Zod |
| Database | MongoDB Atlas Free + Mongoose; GeoJSON + 2dsphere; aggregation for analytics; transactions for status changes |
| Auth | JWT (24 h) in httpOnly SameSite=Lax cookie; bcrypt cost 12; roles `citizen`/`admin` |
| Images | Cloudinary, client compression + **signed direct upload** |
| Hosting | Netlify (static + `/api` proxy) · Render (API) · Atlas · Cloudinary |
| Design process | Watermelon UI = visual reference only; Impeccable = agent design skill for `shape` / `critique` / `audit` / `polish` |

### 13.2 Unresolved compatibility issues / open questions

| # | Item | Status |
|---|---|---|
| 1 | Recharts incompatible with vanilla JS | **Resolved** → Chart.js |
| 2 | Tailwind + Bootstrap clash | **Resolved** → Tailwind dropped |
| 3 | Watermelon UI is React/shadcn/Tailwind based | **Resolved** → reference only |
| 4 | Ward boundary data for the pilot city (polygons may not be available) | **Open** – fall back to centroid-nearest assignment; team to source OSM/municipal data in Phase 2 |
| 5 | Render cold start vs Netlify proxy timeouts on first request | **Mitigated** (keep-alive + retry UX); verify in Phase 10; fallback = serve frontend from Express on Render (single origin, no proxy) |
| 6 | Cloudinary free image-size cap and credit budget | **Verify** exact limits on the team's account in Phase 1 |
| 7 | Atlas Free IP allow-listing with Render dynamic IPs | **Accepted** – `0.0.0.0/0` + strong credentials |
| 8 | `bcrypt` native build on host | **Low risk** – `bcryptjs` fallback |
| 9 | Hindi/Marathi support | **Deferred** (stretch) |

### 13.3 Recommended development order

1. Phase 1 → 2 (setup, models, contract freeze) — **everyone together**
2. Phase 3 (auth) — backend lead; frontend builds shell/login in parallel
3. Phase 4 (report + upload) — the core vertical slice; demo-able milestone
4. Phase 5 (map) and Phase 6 (admin) — can run in parallel
5. Phase 7 (analytics) — after demo data exists
6. Phase 8 (polish) → 9 (test) → 10 (deploy)

**Milestone demo checkpoints:** end of Phase 4 (report → see in list), end of Phase 6 (full citizen→admin loop), end of Phase 8 (presentation-ready).
