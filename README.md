# Smart Society Laundry & Machine Tracking Hub

A production-oriented MERN stack laundry management platform for residential societies, hostels, apartments, and shared laundry facilities, featuring real-time machine tracking, concurrency-safe 40-minute slot reservations, role-based dashboards, and offline-first PWA support.

## 🌐 Live Deployment

- **Frontend (Vercel):** https://smart-laundry-tracking-hub.vercel.app/
- **Backend API (Render):** https://smart-laundry-tracking-system.onrender.com
- **API Docs (Swagger):** https://smart-laundry-tracking-system.onrender.com/api/docs
- **Health & Readiness:** `/health` and `/ready`

> **Note:** On Render's free tier, the backend spins down after 15 minutes of inactivity, so the first request after idle time may take ~30–50 seconds to wake up.

---

## 🚀 Features

- **User Authentication & RBAC** — JWT access tokens (15m, stored in memory) + rotating refresh tokens (`HttpOnly` cookies) across 5 roles: `resident`, `operator`, `maintenance`, `admin`, and `super_admin`
- **24/7 Smart Pre-Booking System** — 36 × 40-minute slots per day, 5-minute temporary holds before confirmation, idempotency keys, and database-enforced double-booking prevention
- **Automatic Lifecycle Tracking** — Server-authoritative 40-minute cycle countdowns with automatic transitions (`CONFIRMED` → `IN_PROGRESS` → `COMPLETED`) and auto-completion of scheduled maintenance windows
- **Real-time Updates** — Authenticated Socket.IO rooms per society/user for live machine statuses, holds, bookings, and notifications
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
# Run all tests (API + Web)
npm test

# Run backend tests only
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

## 🏛️ Database Design

### Collections
- **users** — User accounts, roles, hashed passwords, and `societyId` references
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

- Short-lived JWT access tokens (15m default) kept in JS memory + rotating refresh tokens in `HttpOnly` cookies (`SameSite=None; Secure` in cross-origin production; `SameSite=Lax` in local development)
- Password hashing with `bcryptjs` (12 salt rounds default)
- Request schema validation with Zod across API routes
- Normalized CORS allowlist (`CORS_ORIGIN`) and `trust proxy` configuration behind reverse proxies
- `helmet` security headers and `10mb` JSON/URL-encoded request size limits
- Server-enforced RBAC and `societyId` tenant isolation on endpoints and Socket.IO rooms
- Audit logging for sensitive administrative actions

---

## 📱 Offline Capabilities

The frontend is built as an installable Progressive Web App (PWA) supporting:
- **Installable** on desktop and mobile browsers
- **Offline App Shell** cached via Workbox Service Worker
- **IndexedDB Persistence** via Dexie.js for cached machines, bookings, and offline booking drafts
- **Foreground & Background Sync** with server-authoritative conflict resolution

> **Important:** Offline booking drafts are never treated as confirmed reservations until accepted and validated by the backend upon reconnection.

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
