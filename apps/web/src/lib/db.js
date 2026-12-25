import Dexie from 'dexie';

export const db = new Dexie('SmartLaundryHubDB');

db.version(1).stores({
  cachedMachines: 'id, machineId, status, facilityName',
  cachedBookings: 'id, slotDate, status, machineId',
  offlineQueue: '++id, action, payload, createdAt, status, idempotencyKey',
  syncMeta: 'key, value',
});

export async function queueOfflineAction(action, payload, idempotencyKey) {
  return await db.offlineQueue.add({
    action,
    payload,
    idempotencyKey,
    createdAt: new Date().toISOString(),
    status: 'PENDING',
  });
}

export async function getPendingOfflineActions() {
  return await db.offlineQueue.where('status').equals('PENDING').toArray();
}

export async function markOfflineActionDone(id) {
  return await db.offlineQueue.delete(id);
}
