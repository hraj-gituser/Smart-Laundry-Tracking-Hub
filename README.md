# Smart Society Laundry & Machine Tracking Hub

A production-oriented MERN stack laundry management platform for residential societies, hostels, apartments, and shared laundry facilities, featuring real-time machine tracking, concurrency-safe 40-minute slot reservations, role-based dashboards, and offline-first PWA support.

## 🌐 Live Deployment

- **Frontend (Vercel):** https://smart-laundry-tracking-hub.vercel.app/
- **Backend API (Render):** https://smart-laundry-tracking-system.onrender.com
- **Health & Readiness:** `/health` and `/ready`

> **Note:** On Render's free tier, the backend spins down after 15 minutes of inactivity, so the first request after idle time may take ~30–50 seconds to wake up.

---

## 🚀 Features

- **User Authentication, Sessions & RBAC** — `jti`-tracked 15-min in-memory JWT access tokens (with proactive background renewal) + 7-day rotating `HttpOnly` refresh cookies, **Logout All Devices**, Redis `jti`/session blocklist with automatic TTL, and 5-role RBAC (`resident`, `operator`, `maintenance`, `admin`, `super_admin`)
- **24/7 Smart Pre-Booking System** — 36 × 40-minute daily slots standardized to IST (`Asia/Kolkata`), 5-minute temporary holds before confirmation, idempotency keys, and database-enforced double-booking prevention
- **Automatic Lifecycle Tracking** — Server-authoritative 40-minute cycle countdowns with automatic transitions (`CONFIRMED` → `IN_PROGRESS` → `COMPLETED`) and auto-completion of scheduled maintenance windows
- **Real-time Updates & Instant Session Revocation** — Authenticated Socket.IO rooms per society/user for live machine statuses, bookings, notifications, and instant `auth:force_logout` disconnection across devices on logout/revocation
- **Offline-First PWA** — Installable Vite PWA with Workbox caching, Dexie.js IndexedDB persistence, offline drafts, and sync-on-reconnect
- **Analytics & Operations** — Society-scoped machine utilization, booking trends, peak hours, maintenance scheduling, fault reporting, and audit trails
- **Multi-Tenant Isolation** — Societies/hostels isolated by `societyId` on backend queries and socket rooms

---

## 🏗️ Architecture

```
smart-society-laundry/
├── apps/
│   ├── web/                # React + Vite + Tailwind + PWA frontend (includes vercel.json)
│   └── api/                # Express.js + Mongoose + Socket.IO + BullMQ backend
├── packages/
│   └── shared/             # Shared constants, roles, and statuses (@smart-laundry/shared)
├── scripts/                # MongoDB Docker initialization script
├── docker-compose.yml      # Local Docker stack (MongoDB rs0, Redis, API, Worker, Web)
├── .env.example            # Environment variable template
└── package.json            # Workspace root
```

---

## 📋 Prerequisites

- **Node.js** `>= 18.0.0`
- **MongoDB** `>= 7.0` (MongoDB Atlas or local replica set for transactions)
- **Redis** `>= 7.0` *(optional for local/single-instance fallback; required for distributed hold locks and BullMQ worker queues)*
- **Docker & Docker Compose** *(optional, recommended for local multi-container setup)*

---

## 🐳 Quick Start with Docker

```bash
git clone https://github.com/hraj-gituser/Smart-Laundry-Tracking-Hub.git
cd Smart-Laundry-Tracking-Hub

# Copy environment template
cp .env.example .env

# Start MongoDB (replica set), Redis, API, Worker, and Web
npm run docker:up

# Seed sample societies, machines, and accounts
npm run seed
```

---

## 💻 Local Development Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Start MongoDB & Redis (Optional if using MongoDB Atlas / Upstash)

```bash
# MongoDB with replica set
docker run -d --name smart-laundry-mongo \
  -p 27017:27017 \
  mongo:7 \
  mongod --replSet rs0 --bind_ip_all

docker exec -it smart-laundry-mongo mongosh --eval "rs.initiate({_id: 'rs0', members: [{_id: 0, host: 'localhost:27017'}]})"

# Redis (optional; API runs in fallback mode if Redis is not connected)
docker run -d --name smart-laundry-redis \
  -p 6379:6379 \
  redis:7-alpine \
  redis-server --appendonly yes --notify-keyspace-events Ex
```

### 3. Configure Environment

```bash
cp .env.example .env
# Edit .env with your MongoDB URI, JWT secrets, and optional Redis credentials
```

### 4. Start Servers & Seed Data

```bash
# Seed sample data (run once on an empty database)
npm run seed

# Start both frontend (port 5173) and backend (port 5000)
npm run dev

# Or run individually
npm run dev:api
npm run dev:web
npm run dev:worker   # BullMQ background job worker
```

---

## ☁️ Production Cloud Deployment (Render + Vercel)

- **Backend (Render Web Service):**
  - Build Command: `npm install` *(or `npm install && npm run build`)*
  - Start Command: `npm start`
  - Required Environment Variables: `NODE_ENV=production`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN`, `FRONTEND_URL`, `COOKIE_SAME_SITE=none`, `COOKIE_SECURE=true`, `ENABLE_MACHINE_SIMULATION=true`
  - Optional Redis Environment Variables: `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`
- **Frontend (Vercel):**
  - Framework Preset: `Vite`, Root Directory: `apps/web`, Output Directory: `dist`
  - SPA fallback routing configured via [apps/web/vercel.json](./apps/web/vercel.json)
  - Environment Variables (**Type: Config**): `VITE_API_URL` and `VITE_WS_URL` set to your `https://...onrender.com` API URL (without `/api/v1` or trailing slash)

---

## 🧪 Running Tests

```bash
# Run all tests (25 API + 2 Web Vitest suites)
npm test

# Run backend tests only (MongoMemoryServer + ioredis-mock)
npm run test:api

# Run frontend tests only
npm run test:web
```

---

## 🔧 Available Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Start backend API in production (`apps/api`) |
| `npm run dev` | Start frontend + backend concurrently in development |
| `npm run dev:api` | Start backend API with nodemon |
| `npm run dev:web` | Start Vite frontend dev server |
| `npm run dev:worker` | Start BullMQ background worker |
| `npm run build` | Build shared, API, and web production bundles |
| `npm run build:web` | Build frontend production bundle (`apps/web/dist`) |
| `npm run build:api` | Run API workspace build check |
| `npm test` | Run backend and frontend Vitest suites |
| `npm run test:api` | Run backend tests only |
| `npm run test:web` | Run frontend tests only |
| `npm run lint` | Lint API and web workspaces |
| `npm run format` | Format files with Prettier |
| `npm run seed` | Seed database with sample data |
| `npm run docker:up` | Start Docker Compose services |
| `npm run docker:down` | Stop Docker Compose services |
| `npm run docker:build` | Build Docker images |

---

## 🔑 Development Accounts (Seeded Demo Credentials)

After running `npm run seed`, you can sign in with any of the following sample accounts (also displayed at the bottom of the Login and Register pages):

| Role | Hostel | Email | Password |
| :--- | :--- | :--- | :--- |
| **Super Admin** | All Hostels | `super@smartlaundry.com` | `SuperAdmin123!` |
| **Admin A** | Satish Dhawan Hostel | `admin.a@smartlaundry.com` | `AdminPass123!` |
| **Admin B** | Ramanjuan Hostel | `admin.b@smartlaundry.com` | `AdminPass123!` |
| **Resident A** | Satish Dhawan Hostel | `resident1@smartlaundry.com` | `ResidentPass123!` |
| **Resident B** | Ramanjuan Hostel | `resident6@smartlaundry.com` | `ResidentPass123!` |

> **RBAC, Analytics & Hostel Flow:** Only **Super Admin** can access **Hostels** creation/navigation and the **Faulty Machine Alerts (`>2` maintenances within 7 days)** aggregation pipeline/dashboard panel (`GET /api/v1/analytics/faulty-machines`). **Peak Hours** (`GET /api/v1/analytics/peak-hours`) and **Daily Booking Trends** (`GET /api/v1/analytics/booking-trends`) are accessible across all roles, strictly tenant-isolated to the user's `societyId`. New residents on the **Get Started (Register)** page must select an existing registered hostel from the database-backed dropdown. Resident fault complaints are routed to the **Notifications** bell (with an unread blue indicator) for both Super Admin and the respective Hostel Admin until either marks the complaint solved.

---

## 🏛️ Database Design

### Collections
- **users** — User accounts, roles, `bcrypt`-hashed passwords, `tokensRevokedBefore`, and `societyId` references
- **sessions** — Multi-device session records storing SHA-256 (`crypto`) refresh token hashes with TTL auto-expiry (`expiresAt`)
- **societies** — Hostels / residential society complexes
- **machines** — Washing machines & dryers with real-time cycle timestamps and status
- **bookings** — Reservations with partial unique slot constraints
- **machinehistories** — Machine status change audit trail
- **maintenancetickets** — Maintenance scheduling and fault reports
- **notifications** — User notification records
- **auditlogs** — Administrative action audit trail
- **idempotencykeys** — Deduplication records for retry-safe mutations

### Concurrency Control Strategy

The booking engine combines multiple safeguards to prevent double-booking:

1. **Redis SETNX Hold Lock** *(when Redis is connected)* — Fast distributed lock during temporary 5-minute holds
2. **MongoDB Partial Unique Compound Index** — `{ machineId: 1, slotDate: 1, slotIndex: 1 }` with `partialFilterExpression` on active statuses (`HOLD`, `CONFIRMED`, `IN_PROGRESS`) guarantees at most one active booking per machine and slot at the database level
3. **BullMQ Delayed Jobs & Server Sync Loop** — Automatic expiration of unconfirmed 5-minute holds and time-based cycle/maintenance completion (backed by a 15-second sync interval in `server.js` when Redis/worker isn't active)
4. **Idempotency Keys** — Prevents duplicate bookings on client retries

---

## 🔒 Security Features

- **Stateless + Revocable JWT Auth:** Short-lived in-memory JWT access tokens (`15m`, `jti` + `sessionId` tracked, proactively renewed while online) paired with `7d` rotating `HttpOnly` refresh cookies (`SameSite=None; Secure` in cross-origin production; `SameSite=Lax` locally) and reuse detection
- **Redis `jti`/Session Blocklist:** Revoked access token IDs (`bl:jti:*`), sessions (`bl:sess:*`), and user-wide revocation markers (`bl:user:revoked_before:*`) stored in Redis with automatic TTL matching each token's remaining natural lifetime (with local TTL + MongoDB `Session` fallback when Redis is disconnected)
- **Multi-Device Termination:** `POST /api/v1/auth/logout` and **Logout All Devices** (`POST /api/v1/auth/logout-all`) revoke sessions, clear cookies, and immediately disconnect active Socket.IO connections (`auth:force_logout`) across devices
- **XSS & CSRF Defense:** Zero token storage in `localStorage`/`IndexedDB`, `Authorization: Bearer` headers on protected endpoints, strict normalized CORS (`CORS_ORIGIN`), and `verifyCsrf` (`Origin`/`Referer`, `Sec-Fetch-Site`, and `X-Requested-With` header verification) on cookie-authenticated refresh/logout routes
- **Password & Token Cryptography:** Salted `bcryptjs` password hashing and `crypto` SHA-256 token hashing for refresh tokens and password-reset tokens
- **API Hardening & Isolation:** Zod schema validation, `helmet` security headers, `trust proxy`, `10mb` request size limits, server-enforced RBAC, `societyId` tenant isolation, and administrative audit logging

---

## 📱 Offline Capabilities

The frontend is built as an installable Progressive Web App (PWA) supporting:
- **Installable** on desktop and mobile browsers
- **Offline App Shell & API Caching** via Workbox Service Worker (`generateSW` + `/sw-sync.js`)
- **IndexedDB Persistence** via Dexie.js (`cachedMachines`, `cachedBookings`, `offlineQueue`, and `syncMeta` optimistic hold recovery + non-sensitive UI profile) across offline reloads and closed-tab sessions
- **Active Hold Recovery & Idempotency:** On mount/refresh, `/book` calls `GET /api/v1/bookings/my-active-hold` and restores active holds from IndexedDB + server state; deterministic `idempotencyKey` (`X-Idempotency-Key`) and same-user active-hold recovery prevent duplicate writes and self-conflicts upon network reconnection
- **Service Worker Background Sync (`sync-offline-bookings`):** Replays queued offline holds and confirmations automatically via `sw-sync.js` (closed-tab via `HttpOnly` refresh cookie in RAM) or foreground `useOfflineSync` with conflict detection (`409`)

> **Important:** Offline optimistic holds/confirmations are reconciled authoritatively by the backend against Redis `SETNX` locks and MongoDB partial unique constraints when connectivity returns.

---

## ⚠️ Known Limitations

1. **Email:** Password reset emails require SMTP credentials; otherwise reset flow relies on server logging/config.
2. **Machine Hardware:** Physical IoT telemetry is simulated (`ENABLE_MACHINE_SIMULATION=true`).
3. **Multi-Instance Socket.IO:** Scaling to multiple backend instances requires attaching a Redis Socket.IO adapter.
4. **Redis Optional Fallback:** Without Redis/BullMQ worker running, hold locks and delayed queues fall back to MongoDB's partial unique index and the API's 15-second status sync loop.
5. **Background Sync API:** Automatic background sync depends on browser support; unsupported browsers fall back to foreground sync on reconnect.

---

## 📄 License

MIT
