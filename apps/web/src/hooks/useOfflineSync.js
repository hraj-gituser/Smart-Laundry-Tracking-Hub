import { useEffect, useState, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useOnlineStatus } from './useOnlineStatus';
import { useAuth } from './useAuth';
import {
  getPendingOfflineActions,
  markOfflineActionDone,
  saveActiveHold,
  clearActiveHold,
} from '../lib/db';
import { getAccessToken, refreshAccessToken } from '../lib/api';
import { bookingService } from '../services/bookingService';
import toast from 'react-hot-toast';

export function useOfflineSync() {
  const isOnline = useOnlineStatus();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const runningRef = useRef(false);

  const userId = user?._id || user?.id || null;

  const syncPendingActions = useCallback(async () => {
    if (!isOnline || !userId || runningRef.current) return;

    const executeSync = async () => {
      if (runningRef.current) return;
      runningRef.current = true;
      try {
        const pending = await getPendingOfflineActions(userId);
        if (!pending || pending.length === 0) return;

        setSyncing(true);
        toast.loading('Syncing offline actions...', { id: 'sync-toast' });

        // Ensure fresh in-memory JWT when reconnecting or reopening a closed tab
        if (!getAccessToken()) {
          await refreshAccessToken().catch(() => null);
        }

        const holdIdMap = new Map();
        const syncedHolds = [];
        let hasFailure = false;

        for (const item of pending) {
          try {
            if (item.action === 'CREATE_HOLD') {
              const created = await bookingService.createHold({
                machineId: item.payload.machineId,
                slotDate: item.payload.slotDate,
                slotIndex: item.payload.slotIndex,
                idempotencyKey: item.idempotencyKey,
              });
              holdIdMap.set(`offline-${item.idempotencyKey}`, created._id);
              await saveActiveHold(userId, { ...created, isOfflineOptimistic: false });
              syncedHolds.push(created);
              await markOfflineActionDone(item.id);
            } else if (item.action === 'CONFIRM_BOOKING') {
              let targetId = holdIdMap.get(item.payload.bookingId) || item.payload.bookingId;
              if (String(targetId).startsWith('offline-')) {
                const activeHold = await bookingService.getMyActiveHold();
                if (activeHold?._id) {
                  targetId = activeHold._id;
                }
              }
              if (targetId && !String(targetId).startsWith('offline-')) {
                await bookingService.confirmBooking(targetId, item.idempotencyKey);
                await clearActiveHold(userId);
              }
              await markOfflineActionDone(item.id);
            } else {
              await markOfflineActionDone(item.id);
            }
          } catch (err) {
            if (!err?.response) {
              // Network still unavailable — preserve item in IndexedDB for next sync attempt
              hasFailure = true;
              toast.error('Network still unstable; offline booking remains queued.', {
                id: 'sync-toast',
              });
              break;
            }
            // Server rejected permanently (e.g., 409 slot already taken while offline)
            await markOfflineActionDone(item.id);
            await clearActiveHold(userId);
            hasFailure = true;
            toast.error(`Offline action could not be completed: ${err.message}`, {
              id: 'sync-toast',
            });
          }
        }

        queryClient.invalidateQueries({ queryKey: ['my-active-hold'] });
        queryClient.invalidateQueries({ queryKey: ['my-bookings-active'] });
        queryClient.invalidateQueries({ queryKey: ['my-bookings-all'] });
        queryClient.invalidateQueries({ queryKey: ['machine-slots'] });
        queryClient.invalidateQueries({ queryKey: ['machines'] });
        queryClient.invalidateQueries({ queryKey: ['machines-list'] });
        queryClient.invalidateQueries({ queryKey: ['machines-all'] });
        queryClient.invalidateQueries({ queryKey: ['analytics-trends'] });
        queryClient.invalidateQueries({ queryKey: ['analytics-peak-hours'] });

        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('offline-sync-completed', {
              detail: { userId, syncedHolds },
            })
          );
        }

        if (!hasFailure) {
          toast.success('Offline booking synced cleanly!', { id: 'sync-toast' });
        }
      } finally {
        setSyncing(false);
        runningRef.current = false;
      }
    };

    if (typeof navigator !== 'undefined' && navigator.locks?.request) {
      await navigator.locks.request('smartlaundry-offline-sync', { ifAvailable: true }, async (lock) => {
        if (!lock) return;
        await executeSync();
      });
    } else {
      await executeSync();
    }
  }, [isOnline, userId, queryClient]);

  useEffect(() => {
    syncPendingActions();
  }, [syncPendingActions]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
    const onSwMessage = (event) => {
      if (event.data?.type === 'SYNC_OFFLINE_BOOKINGS') {
        syncPendingActions();
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [syncPendingActions]);

  return { syncing, syncPendingActions };
}
