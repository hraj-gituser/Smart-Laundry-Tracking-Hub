import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { machineService } from '../../services/machineService';
import { bookingService } from '../../services/bookingService';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useAuth } from '../../hooks/useAuth';
import {
  queueOfflineAction,
  saveActiveHold,
  getActiveHold,
  clearActiveHold,
  removeOfflineActionsForHold,
  getPendingOfflineActions,
  cacheMachines,
  getCachedMachines,
  registerBackgroundSync,
  db,
} from '../../lib/db';
import { isOfflineNetworkError } from '../../lib/api';
import { Card, CardHeader, CardTitle, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { TimeSlotPicker } from '../../components/common/ControlsGroup';
import { Spinner } from '../../components/ui/Feedback';
import { useCountdown } from '../../hooks/useCountdown';
import { addDays } from 'date-fns';
import { formatDate, formatSlotTimeRange } from '../../lib/utils';
import { Calendar, CheckCircle2, Clock, ShieldAlert, WashingMachine, WifiOff } from 'lucide-react';
import toast from 'react-hot-toast';

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function saveCachedSlots(machineId, date, slots) {
  if (!db || !machineId || !date || !Array.isArray(slots)) return;
  await db.syncMeta.put({ key: `slots:${machineId}:${date}`, value: slots }).catch(() => {});
}

async function getCachedSlots(machineId, date) {
  if (!db || !machineId || !date) return null;
  const row = await db.syncMeta.get(`slots:${machineId}:${date}`).catch(() => null);
  return row?.value || null;
}

export function BookingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const userId = user?._id || user?.id || null;
  const preselectedMachineId = searchParams.get('machineId') || '';
  const [selectedMachineId, setSelectedMachineId] = useState(preselectedMachineId);
  const [selectedDate, setSelectedDate] = useState(() => formatDate(new Date(), 'yyyy-MM-dd'));
  const [selectedSlot, setSelectedSlot] = useState(null);

  // Hold State (persisted across refreshes, offline reloads & closed tabs)
  const [holdBooking, setHoldBooking] = useState(null);
  const [offlinePendingHold, setOfflinePendingHold] = useState(null);
  const [holding, setHolding] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [offlineMachines, setOfflineMachines] = useState([]);
  const [offlineSlots, setOfflineSlots] = useState([]);

  const { formatted: holdTimer, isExpired: holdExpired } = useCountdown(
    holdBooking?.holdExpiresAt
  );

  // Initial mount & refresh recovery:
  // 1) Immediately hydrate persisted optimistic/server hold from IndexedDB (works offline & across closed tabs)
  // 2) Query GET /api/v1/bookings/my-active-hold when online so refreshing /book sticks to the active hold card
  useEffect(() => {
    let active = true;
    if (!userId) return undefined;

    const hydrateHold = async () => {
      const [localHold, pendingActions] = await Promise.all([
        getActiveHold(userId),
        getPendingOfflineActions(userId),
      ]);
      const pendingHoldItem = pendingActions.find((a) => a.action === 'CREATE_HOLD');
      const hasQueuedConfirm = pendingActions.some((a) => a.action === 'CONFIRM_BOOKING');

      if (!active) return;

      if (pendingHoldItem && !hasQueuedConfirm && localHold) {
        setOfflinePendingHold(pendingHoldItem);
        setHoldBooking(localHold);
      } else if (!isOnline && localHold && !hasQueuedConfirm) {
        setHoldBooking(localHold);
      }

      if (isOnline) {
        try {
          const serverHold = await bookingService.getMyActiveHold();
          if (!active) return;
          if (serverHold && serverHold._id) {
            queryClient.setQueryData(['my-active-hold', userId], serverHold);
            setHoldBooking(serverHold);
            setOfflinePendingHold(null);
            await saveActiveHold(userId, { ...serverHold, isOfflineOptimistic: false });
          } else if (!pendingHoldItem) {
            queryClient.setQueryData(['my-active-hold', userId], null);
            await clearActiveHold(userId);
            setHoldBooking(null);
          }
        } catch (_err) {
          if (localHold && !hasQueuedConfirm) {
            setHoldBooking(localHold);
          }
        }
      }
    };

    hydrateHold();

    const onOfflineSynced = () => {
      hydrateHold();
    };
    window.addEventListener('offline-sync-completed', onOfflineSynced);
    return () => {
      active = false;
      window.removeEventListener('offline-sync-completed', onOfflineSynced);
    };
  }, [userId, isOnline, queryClient]);

  // Keep server hold synced in background when online
  const { data: activeHoldData, isFetching: activeHoldFetching, refetch: refetchActiveHold } = useQuery({
    queryKey: ['my-active-hold', userId],
    queryFn: () => bookingService.getMyActiveHold(),
    enabled: isOnline && Boolean(userId),
    refetchInterval: 15000,
  });

  useEffect(() => {
    if (!isOnline || !userId || offlinePendingHold || activeHoldFetching) return;
    if (activeHoldData && activeHoldData._id) {
      setHoldBooking(activeHoldData);
      saveActiveHold(userId, { ...activeHoldData, isOfflineOptimistic: false });
    } else if (activeHoldData === null && holdBooking && !holdBooking.isOfflineOptimistic) {
      clearActiveHold(userId);
      setHoldBooking(null);
    }
  }, [activeHoldData, activeHoldFetching, isOnline, userId, offlinePendingHold, holdBooking]);

  // Auto-expire locally only when the hold timer genuinely hits 0
  useEffect(() => {
    if (holdExpired && holdBooking) {
      toast.error('Your reservation hold has expired. Please select a slot again.');
      setHoldBooking(null);
      setSelectedSlot(null);
      if (userId) clearActiveHold(userId);
    }
  }, [holdExpired, holdBooking, userId]);

  const { data: machinesData, isLoading: machinesLoading } = useQuery({
    queryKey: ['machines-all'],
    queryFn: async () => {
      const res = await machineService.getMachines({ limit: 100 });
      if (Array.isArray(res?.data)) {
        cacheMachines(res.data).catch(() => {});
      }
      return res;
    },
    enabled: isOnline,
    refetchInterval: 15000,
  });

  useEffect(() => {
    getCachedMachines().then((cached) => {
      if (Array.isArray(cached) && cached.length > 0) setOfflineMachines(cached);
    });
  }, []);

  const {
    data: slotsData,
    isLoading: slotsLoading,
    refetch: refetchSlots,
  } = useQuery({
    queryKey: ['machine-slots', selectedMachineId, selectedDate],
    queryFn: async () => {
      const slots = await bookingService.getAvailability(selectedMachineId, selectedDate);
      saveCachedSlots(selectedMachineId, selectedDate, slots).catch(() => {});
      return slots;
    },
    enabled: isOnline && !!selectedMachineId && !!selectedDate,
    refetchInterval: 15000,
  });

  useEffect(() => {
    if (selectedMachineId && selectedDate) {
      getCachedSlots(selectedMachineId, selectedDate).then((cached) => {
        if (Array.isArray(cached)) setOfflineSlots(cached);
      });
    }
  }, [selectedMachineId, selectedDate]);

  const machines = machinesData?.data || offlineMachines || [];

  // Default select first non-maintenance machine if none selected
  useEffect(() => {
    if (!selectedMachineId && machines.length > 0) {
      const firstAvailable =
        machines.find((m) => m.status !== 'MAINTENANCE' && m.status !== 'OUT_OF_SERVICE') || machines[0];
      setSelectedMachineId(firstAvailable._id);
    }
  }, [machines, selectedMachineId]);

  const rawSlots = slotsData || offlineSlots || [];

  // Recognize the current user's active server OR offline optimistic hold inside the grid
  const slots = useMemo(() => {
    const activeHoldForView = holdBooking;
    const holdMachineId =
      activeHoldForView?.machineId?._id || activeHoldForView?.machineId || null;
    const holdDateStr = activeHoldForView?.slotDate
      ? formatDate(activeHoldForView.slotDate, 'yyyy-MM-dd')
      : null;

    return rawSlots.map((slot) => {
      const isServerOwnHold =
        slot.status === 'held' &&
        Boolean(userId) &&
        slot.booking?.userId?.toString() === userId.toString();

      const matchesLocalHold =
        activeHoldForView &&
        holdMachineId === selectedMachineId &&
        holdDateStr === selectedDate &&
        activeHoldForView.slotIndex === slot.index;

      if (isServerOwnHold || matchesLocalHold) {
        return {
          ...slot,
          status: 'held',
          isOwnHold: true,
          isOfflinePending: Boolean(activeHoldForView?.isOfflineOptimistic),
        };
      }
      return slot;
    });
  }, [rawSlots, holdBooking, userId, selectedMachineId, selectedDate]);

  const selectedMachine = machines.find((m) => m._id === selectedMachineId);
  const isSelectedMachineUnavailable =
    selectedMachine?.status === 'MAINTENANCE' || selectedMachine?.status === 'OUT_OF_SERVICE';

  const queueOptimisticHold = useCallback(
    async (idempotencyKey) => {
      const holdExpiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const optimisticHold = {
        _id: `offline-${idempotencyKey}`,
        idempotencyKey,
        userId,
        machineId: selectedMachine || {
          _id: selectedMachineId,
          machineName: 'Selected Machine',
          facilityName: 'Laundry Room',
        },
        slotDate: selectedDate,
        slotIndex: selectedSlot.index,
        slotStart: selectedSlot.start,
        slotEnd: selectedSlot.end,
        status: 'HOLD',
        holdExpiresAt,
        isOfflineOptimistic: true,
      };

      const queuedId = await queueOfflineAction(
        'CREATE_HOLD',
        {
          machineId: selectedMachineId,
          slotDate: selectedDate,
          slotIndex: selectedSlot.index,
        },
        idempotencyKey,
        userId
      );
      await saveActiveHold(userId, optimisticHold);
      await registerBackgroundSync('sync-offline-bookings');
      setOfflinePendingHold({ id: queuedId, idempotencyKey });
      setHoldBooking(optimisticHold);
      toast.success('Offline hold active! Will auto-sync when connection returns.');
    },
    [selectedMachine, selectedMachineId, selectedDate, selectedSlot, userId]
  );

  const todayDateStr = formatDate(new Date(), 'yyyy-MM-dd');
  const maxAdvanceDateStr = formatDate(addDays(new Date(), 7), 'yyyy-MM-dd');

  const handleCreateHold = async () => {
    if (!selectedMachineId || !selectedSlot) {
      toast.error('Please select both a machine and a 40-minute slot');
      return;
    }

    if (selectedDate < todayDateStr) {
      toast.error('Cannot book a time slot in the past');
      return;
    }

    if (selectedDate > maxAdvanceDateStr) {
      toast.error('Cannot book more than 7 days in advance');
      return;
    }

    const idempotencyKey = generateIdempotencyKey();

    if (!isOnline) {
      await queueOptimisticHold(idempotencyKey);
      return;
    }

    setHolding(true);
    try {
      const res = await bookingService.createHold({
        machineId: selectedMachineId,
        slotDate: selectedDate,
        slotIndex: selectedSlot.index,
        idempotencyKey,
      });

      setOfflinePendingHold(null);
      queryClient.setQueryData(['my-active-hold', userId], res);
      setHoldBooking(res);
      if (userId) await saveActiveHold(userId, { ...res, isOfflineOptimistic: false });
      queryClient.invalidateQueries({ queryKey: ['my-active-hold'] });
      queryClient.invalidateQueries({ queryKey: ['machine-slots'] });
      toast.success('Slot temporarily locked! Confirm within 5 minutes.');
    } catch (err) {
      // Seamless fallback to offline optimistic hold ONLY when genuinely offline / network dropped
      if (isOfflineNetworkError(err)) {
        await queueOptimisticHold(idempotencyKey);
      } else {
        toast.error(err.message || 'Slot hold failed');
        refetchSlots();
      }
    } finally {
      setHolding(false);
    }
  };

  const handleConfirmBooking = async () => {
    if (!holdBooking?._id) return;
    const confirmIdempotencyKey = generateIdempotencyKey();

    if (!isOnline || holdBooking.isOfflineOptimistic) {
      setConfirming(true);
      try {
        await queueOfflineAction(
          'CONFIRM_BOOKING',
          {
            bookingId: holdBooking._id,
            holdIdempotencyKey: holdBooking.idempotencyKey,
          },
          confirmIdempotencyKey,
          userId
        );
        await registerBackgroundSync('sync-offline-bookings');
        if (userId) await clearActiveHold(userId);
        setHoldBooking(null);
        setOfflinePendingHold(null);
        toast.success('Confirmation queued offline! It will finalize automatically when back online.');
        navigate('/my-bookings');
      } finally {
        setConfirming(false);
      }
      return;
    }

    setConfirming(true);
    try {
      await bookingService.confirmBooking(holdBooking._id, confirmIdempotencyKey);
      if (userId) await clearActiveHold(userId);
      setHoldBooking(null);
      queryClient.invalidateQueries({ queryKey: ['my-active-hold'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings-active'] });
      queryClient.invalidateQueries({ queryKey: ['machine-slots'] });
      toast.success('Booking confirmed successfully!');
      navigate('/my-bookings');
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        await queueOfflineAction(
          'CONFIRM_BOOKING',
          { bookingId: holdBooking._id, holdIdempotencyKey: holdBooking.idempotencyKey },
          confirmIdempotencyKey,
          userId
        );
        await registerBackgroundSync('sync-offline-bookings');
        toast.success('Network interrupted — confirmation queued for Background Sync!');
      } else {
        if (err.status === 400 || err.status === 404 || err.status === 409) {
          if (userId) await clearActiveHold(userId);
          setHoldBooking(null);
          queryClient.invalidateQueries({ queryKey: ['my-active-hold'] });
          refetchSlots();
        }
        toast.error(err.message || 'Confirmation failed');
      }
    } finally {
      setConfirming(false);
    }
  };

  const handleCancelHold = async () => {
    if (!holdBooking?._id) return;
    try {
      if (holdBooking.isOfflineOptimistic) {
        await removeOfflineActionsForHold(holdBooking.idempotencyKey);
      } else {
        await bookingService.cancelBooking(holdBooking._id, 'Resident cancelled temporary hold');
      }
      if (userId) await clearActiveHold(userId);
      setHoldBooking(null);
      setOfflinePendingHold(null);
      setSelectedSlot(null);
      queryClient.invalidateQueries({ queryKey: ['my-active-hold'] });
      refetchSlots();
      toast('Hold released');
    } catch (_err) {
      toast.error('Failed to cancel hold');
    }
  };

  const holdMachineDisplay =
    holdBooking?.machineId?.machineName
      ? holdBooking.machineId
      : machines.find((m) => m._id === (holdBooking?.machineId?._id || holdBooking?.machineId)) ||
        selectedMachine;

  const holdSlotRange = holdBooking?.slotStart && holdBooking?.slotEnd
    ? formatSlotTimeRange({ start: holdBooking.slotStart, end: holdBooking.slotEnd })
    : formatSlotTimeRange(selectedSlot);

  const holdDateDisplay = holdBooking?.slotDate
    ? formatDate(holdBooking.slotDate, 'yyyy-MM-dd')
    : selectedDate;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Book Laundry Machine</h1>
          <p className="text-sm text-slate-500 mt-1">
            Select machine, date, and guaranteed 40-minute slot. Holds expire in 5 minutes.
          </p>
        </div>
        {!isOnline && (
          <Badge variant="warning" className="flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5" />
            Offline Queue Mode
          </Badge>
        )}
      </div>

      {holdBooking && !holdExpired ? (
        /* Step 3: Persistent Temporary Hold Confirmation Screen */
        <Card className="border-primary-200 bg-primary-50/20 shadow-md">
          <CardHeader className="bg-primary-50/60">
            <CardTitle className="text-primary-800 flex items-center gap-2">
              <Clock className="w-5 h-5 text-primary-600" />
              {holdBooking.isOfflineOptimistic
                ? 'Optimistic Hold Active (Offline Sync Queued)'
                : 'Temporary Hold Active'}
            </CardTitle>
            <div className="px-3 py-1 bg-primary-600 text-white rounded-full font-mono text-xs font-bold animate-pulse">
              {holdTimer}
            </div>
          </CardHeader>
          <CardBody className="p-6 space-y-4">
            <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-2 text-sm text-slate-700">
              <p>
                <strong>Machine:</strong> {holdMachineDisplay?.machineName || 'Washing Machine'}{' '}
                {holdMachineDisplay?.facilityName ? `(${holdMachineDisplay.facilityName})` : ''}
              </p>
              <p><strong>Cycle:</strong> 40 Minutes (Wash + Tumble Dry)</p>
              <p><strong>Slot:</strong> {holdSlotRange} on {holdDateDisplay}</p>
              <p>
                <strong>Status:</strong>{' '}
                <span className="text-amber-600 font-semibold uppercase">
                  {holdBooking.isOfflineOptimistic
                    ? 'Pending Background Sync (Held Locally)'
                    : 'Temporary Hold (Locked for You)'}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Button
                loading={confirming}
                onClick={handleConfirmBooking}
                icon={CheckCircle2}
                className="flex-1"
              >
                {holdBooking.isOfflineOptimistic || !isOnline
                  ? 'Queue Confirmation Offline'
                  : 'Confirm Reservation Now'}
              </Button>
              <Button variant="secondary" onClick={handleCancelHold}>
                Release Hold
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : (
        /* Steps 1 & 2: Machine Selection + Slot Selection */
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>1. Select Machine</CardTitle>
            </CardHeader>
            <CardBody className="p-6">
              {machinesLoading && machines.length === 0 ? (
                <Spinner />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {machines.map((m) => (
                    <button
                      key={m._id}
                      type="button"
                      disabled={m.status === 'MAINTENANCE' || m.status === 'OUT_OF_SERVICE'}
                      onClick={() => {
                        setSelectedMachineId(m._id);
                        setSelectedSlot(null);
                      }}
                      className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3 ${
                        selectedMachineId === m._id
                          ? 'border-primary-600 bg-primary-50/50 ring-2 ring-primary-300'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      } ${
                        m.status === 'MAINTENANCE' || m.status === 'OUT_OF_SERVICE'
                          ? 'opacity-50 cursor-not-allowed bg-slate-50'
                          : ''
                      }`}
                    >
                      <div className="p-2 bg-slate-100 text-slate-700 rounded-lg">
                        <WashingMachine className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-semibold text-sm text-slate-800">{m.machineName}</h4>
                        <p className="text-xs text-slate-500">{m.facilityName} • {m.capacity}kg</p>
                        <span className="text-[10px] font-bold uppercase tracking-wider mt-1 inline-block text-slate-400">
                          {m.status}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <CardTitle>2. Choose Date & Authoritative 40-Min Slot</CardTitle>
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-400" />
                <input
                  type="date"
                  min={todayDateStr}
                  max={maxAdvanceDateStr}
                  value={selectedDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    if (nextDate && nextDate > maxAdvanceDateStr) {
                      toast.error('Cannot book more than 7 days in advance');
                    }
                    setSelectedDate(nextDate);
                    setSelectedSlot(null);
                  }}
                  className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm bg-white text-slate-700 focus:ring-primary-500"
                />
              </div>
            </CardHeader>
            <CardBody className="p-6">
              {isSelectedMachineUnavailable && (
                <div className="mb-5 p-4 rounded-xl border border-rose-200 bg-rose-50 flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <p className="text-xs font-medium text-rose-800 leading-relaxed">
                    Sorry!! This machine is under maintenance and you can&apos;t access it right now. Please use the other machines for now if available. Sorry for the inconvenience caused.
                  </p>
                </div>
              )}

              {slotsLoading && slots.length === 0 ? (
                <div className="p-8 flex justify-center"><Spinner /></div>
              ) : (
                <TimeSlotPicker
                  slots={slots}
                  selectedSlot={selectedSlot}
                  onSelectSlot={setSelectedSlot}
                  currentUserId={userId}
                  onResumeHold={() => {
                    refetchActiveHold().then(({ data }) => {
                      if (data) setHoldBooking(data);
                    });
                  }}
                />
              )}

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <div>
                  {selectedSlot && (
                    <p className="text-sm font-medium text-slate-700">
                      Selected: <span className="font-bold text-primary-600">{formatSlotTimeRange(selectedSlot)}</span>
                    </p>
                  )}
                </div>
                <Button
                  loading={holding}
                  disabled={!selectedSlot || isSelectedMachineUnavailable}
                  onClick={handleCreateHold}
                >
                  {isOnline ? 'Hold Slot (5 Mins)' : 'Hold Offline (5 Mins)'}
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
