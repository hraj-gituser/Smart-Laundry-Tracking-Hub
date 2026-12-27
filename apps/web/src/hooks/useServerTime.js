import { useState, useEffect } from 'react';
import api from '../lib/api';

let cachedOffset = 0;
let lastSyncAt = 0;
let inflightSync = null;
const listeners = new Set();

async function syncSharedServerTime(force = false) {
  const now = Date.now();
  if (!force && now - lastSyncAt < 30000) {
    return cachedOffset;
  }
  if (inflightSync) {
    return inflightSync;
  }

  inflightSync = (async () => {
    try {
      const start = Date.now();
      const res = await api.get('/time');
      const end = Date.now();
      const rtt = end - start;
      const serverEpoch = new Date(res.serverTime).getTime();

      // Only apply offset if request wasn't a cold-start outlier and serverTime is valid
      if (!Number.isNaN(serverEpoch) && rtt < 5000) {
        const estimatedClientAtServerResponse = start + rtt / 2;
        const nextOffset = serverEpoch - estimatedClientAtServerResponse;
        // Ignore tiny <1s sub-RTT jitter
        cachedOffset = Math.abs(nextOffset) < 1000 ? 0 : nextOffset;
        lastSyncAt = Date.now();
        listeners.forEach((cb) => cb(cachedOffset));
      }
    } catch (_err) {
      // Fallback to client clock
    } finally {
      inflightSync = null;
    }
    return cachedOffset;
  })();

  return inflightSync;
}

export function useServerTime() {
  const [serverTimeOffset, setServerTimeOffset] = useState(cachedOffset);

  useEffect(() => {
    const onOffsetChange = (val) => setServerTimeOffset(val);
    listeners.add(onOffsetChange);

    syncSharedServerTime();
    const interval = setInterval(() => syncSharedServerTime(true), 60000);

    return () => {
      listeners.delete(onOffsetChange);
      clearInterval(interval);
    };
  }, []);

  const getNow = () => new Date(Date.now() + cachedOffset);

  return { getNow, serverTimeOffset };
}
