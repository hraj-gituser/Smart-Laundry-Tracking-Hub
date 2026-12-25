import { useEffect, useState } from 'react';
import { useOnlineStatus } from './useOnlineStatus';
import { getPendingOfflineActions, markOfflineActionDone } from '../lib/db';
import { bookingService } from '../services/bookingService';
import toast from 'react-hot-toast';

export function useOfflineSync() {
  const isOnline = useOnlineStatus();
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!isOnline) return;

    const syncPendingActions = async () => {
      const pending = await getPendingOfflineActions();
      if (!pending || pending.length === 0) return;

      setSyncing(true);
      toast.loading('Syncing offline actions...', { id: 'sync-toast' });

      for (const item of pending) {
        try {
          if (item.action === 'CREATE_HOLD') {
            await bookingService.createHold({
              ...item.payload,
              idempotencyKey: item.idempotencyKey,
            });
          }
          await markOfflineActionDone(item.id);
        } catch (err) {
          console.error('Failed to sync item', item, err);
          // Don't loop infinitely on permanent rejection
          await markOfflineActionDone(item.id);
          toast.error(`Offline action could not be processed: ${err.message}`);
        }
      }

      setSyncing(false);
      toast.success('Offline synchronization complete', { id: 'sync-toast' });
    };

    syncPendingActions();
  }, [isOnline]);

  return { syncing };
}
