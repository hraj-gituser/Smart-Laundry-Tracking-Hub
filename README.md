# Smart Society Laundry & Machine Tracking Hub

A comprehensive laundry management platform for residential societies, hostels, apartments, and shared laundry facilities. Built with the MERN stack featuring real-time updates, offline capabilities, and robust booking management.

## 🚀 Features

- **User Authentication & Authorization** - JWT-based auth with role-based access control (5 roles)
- **Machine Management** - Track washing machines with real-time status updates
- **Smart Booking System** - Pre-booking with 40-minute slots, temporary holds, and double-booking prevention
- **Real-time Updates** - Socket.IO for live machine status and booking notifications
- **Offline Support** - PWA with IndexedDB caching and background sync
- **Analytics Dashboard** - Machine utilization, booking trends, and usage statistics
- **Maintenance Tracking** - Schedule maintenance, report faults, track repairs
- **Multi-tenant** - Support for multiple societies/hostels with data isolation

## 🏗️ Architecture

```
smart-society-laundry/
├── apps/
│   ├── web/          # React + Vite frontend
│   └── api/          # Express.js backend
├── packages/
│   └── shared/       # Shared constants and types
├── docker-compose.yml
└── package.json      # Workspace root
```

## 📋 Prerequisites

- **Node.js** >= 18.0.0
- **MongoDB** >= 7.0 (with replica set for transactions)
- **Redis** >= 7.0
- **Docker & Docker Compose** (recommended for local development)

## 🐳 Quick Start with Docker

```bash
# Clone and enter project
cd smart-society-laundry

# Copy environment file
cp .env.example .env

# Start all services
docker-compose up -d

# Wait for services to be healthy, then seed the database
npm run seed

# Access the application
# Frontend: http://localhost:5173
# Backend API: http://localhost:5000
# API Docs: http://localhost:5000/api/docs
```

## 💻 Local Development Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Start MongoDB with Replica Set

```bash
# Using Docker (recommended)
docker run -d --name smart-laundry-mongo \
  -p 27017:27017 \
  mongo:7 \
  mongod --replSet rs0 --bind_ip_all

# Initialize replica set
docker exec -it smart-laundry-mongo mongosh --eval "rs.initiate({_id: 'rs0', members: [{_id: 0, host: 'localhost:27017'}]})"
```

### 3. Start Redis

```bash
docker run -d --name smart-laundry-redis \
  -p 6379:6379 \
  redis:7-alpine \
  redis-server --appendonly yes --notify-keyspace-events Ex
```

### 4. Configure Environment

```bash
cp .env.example .env
# Edit .env with your settings
```

### 5. Start Development Servers

```bash
# Start both frontend and backend
npm run dev

# Or start individually
npm run dev:api     # Backend on port 5000
npm run dev:web     # Frontend on port 5173
npm run dev:worker  # Background job worker
```

### 6. Seed Database

```bash
npm run seed
```

## 🔑 Default Development Accounts

| Role | Email | Password |
|------|-------|----------|
| Super Admin | super@smartlaundry.com | SuperAdmin123! |
| Admin (Hostel A) | admin.a@smartlaundry.com | AdminPass123! |
| Admin (Hostel B) | admin.b@smartlaundry.com | AdminPass123! |
| Operator | operator1@smartlaundry.com | OperatorPass123! |
| Maintenance | maint1@smartlaundry.com | MaintPass123! |
| Resident | resident1@smartlaundry.com | ResidentPass123! |

## 🧪 Running Tests

```bash
# Run all tests
npm test

# Run backend tests only
npm run test:api

# Run frontend tests only
npm run test:web
```

## 📡 API Documentation

When the backend is running, visit:
- **Swagger UI**: http://localhost:5000/api/docs
- **Health Check**: http://localhost:5000/health
- **Readiness**: http://localhost:5000/ready

## 🔧 Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start frontend + backend in development |
| `npm run dev:api` | Start backend only |
| `npm run dev:web` | Start frontend only |
| `npm run dev:worker` | Start background job worker |
| `npm run build` | Build all packages |
| `npm run test` | Run all tests |
| `npm run lint` | Lint all code |
| `npm run format` | Format code with Prettier |
| `npm run seed` | Seed database with sample data |
| `npm run docker:up` | Start Docker services |
| `npm run docker:down` | Stop Docker services |

## 🏛️ Database Design

### Collections
- **users** - User accounts with roles and society references
- **societies** - Hostels/apartment complexes
- **machines** - Washing machines with status tracking
- **bookings** - Reservations with unique slot constraints
- **machinehistories** - Machine status change audit trail
- **maintenancetickets** - Maintenance scheduling and tracking
- **notifications** - User notification records
- **auditlogs** - Administrative action audit trail
- **idempotencykeys** - Prevent duplicate operations

### Concurrency Control Strategy

The booking system uses a **multi-layer approach** to prevent double-booking:

1. **Redis SETNX** - Fast distributed lock for temporary hold coordination
2. **MongoDB Unique Compound Index** - `{ machineId, slotDate, slotIndex }` with partial filter on active statuses ensures only one active booking per machine per slot at the database level
3. **BullMQ Delayed Jobs** - Automatic hold expiration after 5 minutes
4. **Idempotency Keys** - Prevent duplicate booking creation on retries

This strategy remains correct under:
- Concurrent requests
- Server restarts
- Redis failures (MongoDB constraint is the final safety net)
- Network retries

## 🔒 Security Features

- JWT access tokens (15-min expiry) + rotating refresh tokens (HttpOnly cookies)
- bcrypt password hashing (12 salt rounds)
- Rate limiting on all endpoints and stricter limits on auth endpoints
- Input validation with Zod on all endpoints
- CORS configuration
- Helmet security headers
- Request size limits
- NoSQL injection protection
- Role-based access control enforced on backend
- Audit logging for admin actions
- CSRF protection via SameSite cookies

## 📱 Offline Capabilities

The application is a Progressive Web App (PWA) supporting:
- **Installable** on mobile and desktop
- **Offline shell** - App loads without network
- **Cached data** - Machines and bookings cached in IndexedDB
- **Offline drafts** - Queue booking requests when offline
- **Background Sync** - Auto-sync when connectivity returns
- **Conflict resolution** - Server data takes precedence on sync

**Important**: Offline booking drafts are NOT confirmed reservations. They are synced and validated by the server when connectivity returns.

## ⚠️ Known Limitations

1. **Email**: Password reset requires SMTP configuration. In development, reset tokens are logged to console.
2. **Machine Simulation**: Physical IoT integration is simulated. Enable with `ENABLE_MACHINE_SIMULATION=true`.
3. **Multi-instance Socket.IO**: For multiple API instances, configure a Redis adapter (documented but requires setup).
4. **Background Sync**: Only available in browsers supporting the Background Sync API. Falls back to foreground sync.
5. **MongoDB Transactions**: Requires replica set configuration (included in Docker setup).

## 📄 License

MIT
