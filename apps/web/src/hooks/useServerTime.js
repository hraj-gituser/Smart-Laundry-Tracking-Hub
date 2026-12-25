import { useState, useEffect } from 'react';
import api from '../lib/api';

export function useServerTime() {
  const [serverTimeOffset, setServerTimeOffset] = useState(0);

  useEffect(() => {
    const syncTime = async () => {
      try {
        const start = Date.now();
        const res = await api.get('/time');
        const end = Date.now();
        const latency = (end - start) / 2;
        const serverEpoch = new Date(res.serverTime).getTime();
        const offset = serverEpoch - (end - latency);
        setServerTimeOffset(offset);
      } catch (err) {
        // Fallback to client clock
        setServerTimeOffset(0);
      }
    };

    syncTime();
    const interval = setInterval(syncTime, 60000);
    return () => clearInterval(interval);
  }, []);

  const getNow = () => new Date(Date.now() + serverTimeOffset);

  return { getNow, serverTimeOffset };
}
