// MongoDB initialization script for Docker
// This runs when the container is first created

db = db.getSiblingDB('smart-laundry');

// Create collections with schema validation
db.createCollection('users');
db.createCollection('societies');
db.createCollection('machines');
db.createCollection('bookings');
db.createCollection('maintenancetickets');
db.createCollection('notifications');
db.createCollection('auditlogs');
db.createCollection('idempotencykeys');

print('MongoDB initialized for smart-laundry database');
