import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { machineService } from '../../services/machineService';
import { bookingService } from '../../services/bookingService';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { queueOfflineAction } from '../../lib/db';
import { Card, CardHeader, CardTitle, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { TimeSlotPicker } from '../../components/common/ControlsGroup';
import { Spinner } from '../../components/ui/Feedback';
import { useCountdown } from '../../hooks/useCountdown';
import { format, addDays } from 'date-fns';
import { Calendar, CheckCircle2, Clock, ShieldAlert, WashingMachine } from 'lucide-react';
import toast from 'react-hot-toast';
 
export function BookingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();

  const preselectedMachineId = searchParams.get('machineId') || '';
  const [selectedMachineId, setSelectedMachineId] = useState(preselectedMachineId);
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [selectedSlot, setSelectedSlot] = useState(null);

  // Hold State
  const [holdBooking, setHoldBooking] = useState(null);
  const [holding, setHolding] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const { formatted: holdTimer, isExpired: holdExpired } = useCountdown(
    holdBooking?.holdExpiresAt
  );

  // Auto-expire locally if timer reaches 0
  useEffect(() => {
    if (holdExpired) {
      toast.error('Your reservation hold has expired. Please select a slot again.');
      setHoldBooking(null);
      setSelectedSlot(null);
    }
  }, [holdExpired]);

  const { data: machinesData, isLoading: machinesLoading } = useQuery({
    queryKey: ['machines-all'],
    queryFn: () => machineService.getMachines({ limit: 100 }),
    refetchInterval: 15000,
  });

  const { data: slotsData, isLoading: slotsLoading, refetch: refetchSlots } = useQuery({
    queryKey: ['machine-slots', selectedMachineId, selectedDate],
    queryFn: () => bookingService.getAvailability(selectedMachineId, selectedDate),
    enabled: !!selectedMachineId && !!selectedDate,
    refetchInterval: 15000,
  });

  const machines = machinesData?.data || [];
  const slots = slotsData || [];

  // Default select first non-maintenance machine if none selected
  useEffect(() => {
    if (!selectedMachineId && machines.length > 0) {
      const firstAvailable =
        machines.find((m) => m.status !== 'MAINTENANCE' && m.status !== 'OUT_OF_SERVICE') || machines[0];
      setSelectedMachineId(firstAvailable._id);
    }
  }, [machines, selectedMachineId]);

  const handleCreateHold = async () => {
    if (!selectedMachineId || !selectedSlot) {
      toast.error('Please select both a machine and a 40-minute slot');
      return;
    }

    const idempotencyKey = `hold-${selectedMachineId}-${selectedDate}-${selectedSlot.index}-${Date.now()}`;

    if (!isOnline) {
      // Offline hold queuing
      await queueOfflineAction('CREATE_HOLD', {
        machineId: selectedMachineId,
        slotDate: selectedDate,
        slotIndex: selectedSlot.index,
      }, idempotencyKey);
      toast.success('Queued offline! Will automatically hold when network returns.');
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

      setHoldBooking(res);
      toast.success('Slot temporarily locked! Confirm within 5 minutes.');
    } catch (err) {
      toast.error(err.message || 'Slot hold failed');
      refetchSlots();
    } finally {
      setHolding(false);
    }
  };

  const handleConfirmBooking = async () => {
    if (!holdBooking?._id) return;

    setConfirming(true);
    try {
      await bookingService.confirmBooking(holdBooking._id);
      toast.success('Booking confirmed successfully!');
      navigate('/my-bookings');
    } catch (err) {
      toast.error(err.message || 'Confirmation failed');
    } finally {
      setConfirming(false);
    }
  };

  const handleCancelHold = async () => {
    if (!holdBooking?._id) return;
    try {
      await bookingService.cancelBooking(holdBooking._id, 'Resident cancelled temporary hold');
      setHoldBooking(null);
      setSelectedSlot(null);
      refetchSlots();
      toast('Hold released');
    } catch (err) {
      toast.error('Failed to cancel hold');
    }
  };

  const selectedMachine = machines.find((m) => m._id === selectedMachineId);
  const isSelectedMachineUnavailable =
    selectedMachine?.status === 'MAINTENANCE' || selectedMachine?.status === 'OUT_OF_SERVICE';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Book Laundry Machine</h1>
        <p className="text-sm text-slate-500 mt-1">
          Select machine, date, and guaranteed 40-minute slot. Holds expire in 5 minutes.
        </p>
      </div>

      {holdBooking && !holdExpired ? (
        /* Step 3: Temporary Hold Confirmation Screen */
        <Card className="border-primary-200 bg-primary-50/20 shadow-md">
          <CardHeader className="bg-primary-50/60">
            <CardTitle className="text-primary-800 flex items-center gap-2">
              <Clock className="w-5 h-5 text-primary-600" />
              Temporary Hold Active
            </CardTitle>
            <div className="px-3 py-1 bg-primary-600 text-white rounded-full font-mono text-xs font-bold animate-pulse">
              {holdTimer}
            </div>
          </CardHeader>
          <CardBody className="p-6 space-y-4">
            <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-2 text-sm text-slate-700">
              <p><strong>Machine:</strong> {selectedMachine?.machineName} ({selectedMachine?.facilityName})</p>
              <p><strong>Cycle:</strong> 40 Minutes (Wash + Tumble Dry)</p>
              <p><strong>Slot:</strong> {selectedSlot?.label} on {selectedDate}</p>
              <p><strong>Status:</strong> <span className="text-amber-600 font-semibold uppercase">Temporary Hold</span></p>
            </div>

            <div className="flex items-center gap-3">
              <Button
                loading={confirming}
                onClick={handleConfirmBooking}
                icon={CheckCircle2}
                className="flex-1"
              >
                Confirm Reservation Now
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
              {machinesLoading ? (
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
                  min={format(new Date(), 'yyyy-MM-dd')}
                  max={format(addDays(new Date(), 7), 'yyyy-MM-dd')}
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setSelectedSlot(null);
                  }}
                  className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm bg-white text-slate-700 focus:ring-primary-500"
                />
              </div>
            </CardHeader>
            <CardBody className="p-6">
              {isSelectedMachineUnavailable && (
                <div className="mb-5 p-4 rounded-xl border border-rose-200 bg-rose-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <p className="text-xs font-medium text-rose-800 leading-relaxed">
                      Sorry!! This machine is under maintenance and you can&apos;t access it right now. Please select another available machine above.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => navigate(`/machines/${selectedMachine._id}`)}
                  >
                    Maintenance Details
                  </Button>
                </div>
              )}

              {slotsLoading ? (
                <div className="p-8 flex justify-center"><Spinner /></div>
              ) : (
                <TimeSlotPicker
                  slots={slots}
                  selectedSlot={selectedSlot}
                  onSelectSlot={setSelectedSlot}
                />
              )}

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <div>
                  {selectedSlot && (
                    <p className="text-sm font-medium text-slate-700">
                      Selected: <span className="font-bold text-primary-600">{selectedSlot.label}</span>
                    </p>
                  )}
                </div>
                <Button
                  loading={holding}
                  disabled={!selectedSlot || isSelectedMachineUnavailable}
                  onClick={handleCreateHold}
                >
                  Hold Slot (5 Mins)
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
