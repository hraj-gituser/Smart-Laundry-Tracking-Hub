/* eslint-disable no-restricted-globals */
/**
 * Service Worker Background Sync handler for offline booking holds/confirmations.
 * Executes when network connectivity is restored — even if the tab was closed —
 * relying on the HttpOnly refresh cookie to mint a short-lived in-memory access token.
 */

const DB_NAME = 'SmartLaundryHubDB';

function openIDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function getAllFromStore(db, storeName) {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(storeName)) return resolve([]);
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function getMetaValue(db, key) {
  return new Promise((resolve) => {
    if (!db.objectStoreNames.contains('syncMeta')) return resolve(null);
    const tx = db.transaction('syncMeta', 'readonly');
    const req = tx.objectStore('syncMeta').get(key);
    req.onsuccess = () => resolve(req.result ? req.result.value : null);
    req.onerror = () => resolve(null);
  });
}

function setMetaValue(db, key, value) {
  return new Promise((resolve) => {
    if (!db.objectStoreNames.contains('syncMeta')) return resolve();
    const tx = db.transaction('syncMeta', 'readwrite');
    tx.objectStore('syncMeta').put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

function deleteFromStore(db, storeName, key) {
  return new Promise((resolve) => {
    if (!db.objectStoreNames.contains(storeName)) return resolve();
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

async function replayOfflineQueueInSW() {
  const windowClients = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });

  // If at least one app tab is open, delegate sync to useOfflineSync so React Query & toasts update cleanly
  if (windowClients && windowClients.length > 0) {
    windowClients.forEach((client) => {
      client.postMessage({ type: 'SYNC_OFFLINE_BOOKINGS' });
    });
    return;
  }

  // Closed-tab Background Sync path
  let db;
  try {
    db = await openIDB();
    const queue = await getAllFromStore(db, 'offlineQueue');
    const pending = queue.filter((item) => item.status === 'PENDING');
    if (pending.length === 0) return;

    const apiBase = (await getMetaValue(db, 'apiBase')) || '/api/v1';

    // Obtain transient access token using the HttpOnly refresh cookie
    const refreshRes = await fetch(`${apiBase}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: '{}',
    });

    if (!refreshRes.ok) return;
    const refreshJson = await refreshRes.json();
    const token = refreshJson?.data?.accessToken;
    if (!token) return;

    const resolvedHoldIds = {};

    for (const item of pending) {
      try {
        if (item.action === 'CREATE_HOLD') {
          const res = await fetch(`${apiBase}/bookings/holds`, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              'X-Idempotency-Key': item.idempotencyKey,
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({
              machineId: item.payload.machineId,
              slotDate: item.payload.slotDate,
              slotIndex: item.payload.slotIndex,
              idempotencyKey: item.idempotencyKey,
            }),
          });

          if (res.ok) {
            const data = await res.json();
            const syncedBooking = data?.data;
            if (syncedBooking?._id) {
              resolvedHoldIds[`offline-${item.idempotencyKey}`] = syncedBooking._id;
              if (item.userId) {
                await setMetaValue(db, `activeHold:${item.userId}`, syncedBooking);
              }
            }
            await deleteFromStore(db, 'offlineQueue', item.id);
          } else if (res.status === 400 || res.status === 403 || res.status === 404 || res.status === 409) {
            await deleteFromStore(db, 'offlineQueue', item.id);
            if (item.userId) {
              await deleteFromStore(db, 'syncMeta', `activeHold:${item.userId}`);
            }
          }
        } else if (item.action === 'CONFIRM_BOOKING') {
          const bookingId =
            resolvedHoldIds[item.payload.bookingId] || item.payload.bookingId;
          if (!bookingId || String(bookingId).startsWith('offline-')) {
            await deleteFromStore(db, 'offlineQueue', item.id);
            continue;
          }
          const res = await fetch(`${apiBase}/bookings/${bookingId}/confirm`, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              'X-Idempotency-Key': item.idempotencyKey,
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ idempotencyKey: item.idempotencyKey }),
          });
          if (res.ok || res.status === 400 || res.status === 403 || res.status === 404 || res.status === 409) {
            await deleteFromStore(db, 'offlineQueue', item.id);
            if (res.ok && item.userId) {
              await deleteFromStore(db, 'syncMeta', `activeHold:${item.userId}`);
            }
          }
        }
      } catch (_err) {
        // Leave pending if network still unstable; browser will retry Background Sync
      }
    }
  } finally {
    if (db) db.close();
  }
}

self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-offline-bookings') {
    event.waitUntil(replayOfflineQueueInSW());
  }
});
