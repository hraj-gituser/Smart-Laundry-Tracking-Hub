import Dexie from 'dexie';

const hasIndexedDB = typeof indexedDB !== 'undefined';

export const db = hasIndexedDB ? new Dexie('SmartLaundryHubDB') : null;

if (db) {
  db.version(1).stores({
    cachedMachines: 'id, machineId, status, facilityName',
    cachedBookings: 'id, slotDate, status, machineId',
    offlineQueue: '++id, action, payload, createdAt, status, idempotencyKey',
    syncMeta: 'key, value',
  });

  db.version(2).stores({
    cachedMachines: 'id, machineId, status, facilityName',
    cachedBookings: 'id, slotDate, status, machineId',
    offlineQueue: '++id, userId, action, payload, createdAt, status, idempotencyKey',
    syncMeta: 'key, value',
  });
}

export async function queueOfflineAction(action, payload, idempotencyKey, userId = null) {
  if (!db) return null;
  if (idempotencyKey) {
    const existing = await db.offlineQueue.where('idempotencyKey').equals(idempotencyKey).first();
    if (existing) return existing.id;
  }
  return await db.offlineQueue.add({
    userId,
    action,
    payload,
    idempotencyKey,
    createdAt: new Date().toISOString(),
    status: 'PENDING',
  });
}

export async function getPendingOfflineActions(userId = null) {
  if (!db) return [];
  const pending = await db.offlineQueue.where('status').equals('PENDING').toArray();
  if (!userId) return pending;
  return pending.filter((item) => !item.userId || item.userId === userId);
}

export async function markOfflineActionDone(id) {
  if (!db) return null;
  return await db.offlineQueue.delete(id);
}

export async function removeOfflineActionsForHold(holdIdempotencyKey) {
  if (!db || !holdIdempotencyKey) return;
  const all = await db.offlineQueue.toArray();
  const matchingIds = all
    .filter(
      (item) =>
        item.idempotencyKey === holdIdempotencyKey ||
        item.payload?.holdIdempotencyKey === holdIdempotencyKey
    )
    .map((item) => item.id);
  if (matchingIds.length > 0) {
    await db.offlineQueue.bulkDelete(matchingIds);
  }
}

export async function saveActiveHold(userId, holdBooking) {
  if (!db || !userId || !holdBooking) return;
  await db.syncMeta.put({
    key: `activeHold:${userId}`,
    value: holdBooking,
  });
}

export async function getActiveHold(userId) {
  if (!db || !userId) return null;
  const row = await db.syncMeta.get(`activeHold:${userId}`);
  const hold = row?.value || null;
  if (!hold) return null;
  if (hold.holdExpiresAt && new Date(hold.holdExpiresAt).getTime() <= Date.now()) {
    await clearActiveHold(userId);
    return null;
  }
  return hold;
}

export async function clearActiveHold(userId) {
  if (!db || !userId) return;
  await db.syncMeta.delete(`activeHold:${userId}`);
}

/**
 * Stores non-sensitive user display metadata (never tokens) so offline reloads
 * retain offline booking queue UI instead of redirecting away to /login.
 */
export async function saveUserSession(user) {
  if (!db || !user) return;
  const safeProfile = {
    _id: user._id || user.id,
    id: user._id || user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    societyId: user.societyId,
  };
  await db.syncMeta.put({ key: 'userSession', value: safeProfile });
}

export async function getUserSession() {
  if (!db) return null;
  const row = await db.syncMeta.get('userSession');
  return row?.value || null;
}

export async function clearUserSession() {
  if (!db) return;
  await db.syncMeta.delete('userSession');
}

export async function setApiBaseMeta(baseUrl) {
  if (!db || !baseUrl) return;
  await db.syncMeta.put({ key: 'apiBase', value: baseUrl });
}

export async function cacheMachines(machines) {
  if (!db || !Array.isArray(machines)) return;
  const rows = machines.map((m) => ({ ...m, id: m._id }));
  await db.cachedMachines.clear();
  if (rows.length > 0) await db.cachedMachines.bulkPut(rows);
}

export async function getCachedMachines() {
  if (!db) return [];
  return await db.cachedMachines.toArray();
}

export async function cacheBookings(bookings) {
  if (!db || !Array.isArray(bookings)) return;
  const rows = bookings.map((b) => ({ ...b, id: b._id }));
  await db.cachedBookings.clear();
  if (rows.length > 0) await db.cachedBookings.bulkPut(rows);
}

export async function getCachedBookings() {
  if (!db) return [];
  return await db.cachedBookings.toArray();
}

export async function registerBackgroundSync(tag = 'sync-offline-bookings') {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    if (registration && 'sync' in registration) {
      await registration.sync.register(tag);
      return true;
    }
  } catch (_err) {
    // Fallback handled automatically by useOfflineSync online listener
  }
  return false;
}
