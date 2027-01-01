import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { machineService } from '../../services/machineService';
import { bookingService } from '../../services/bookingService';
import { useAuth } from '../../hooks/useAuth';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { cacheMachines, getCachedMachines, cacheBookings, getCachedBookings, clearActiveHold } from '../../lib/db';
import { StatsCard } from '../../components/common/ControlsGroup';
import { MachineCard } from '../../components/common/MachineCard';
import { BookingCard } from '../../components/common/BookingCard';
import { UsageAnalyticsSection } from '../../components/common/UsageAnalyticsSection';
import { WashingMachine, CalendarCheck, Clock, Plus } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Spinner, EmptyState } from '../../components/ui/Feedback';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

export function ResidentDashboard() {
  const { user } = useAuth();
  const isOnline = useOnlineStatus();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [cachedMachines, setCachedMachines] = useState([]);
  const [cachedBookings, setCachedBookings] = useState([]);

  useEffect(() => {
    getCachedMachines().then(setCachedMachines);
    getCachedBookings().then(setCachedBookings);
  }, []);

  const { data: machinesData, isLoading: machinesLoading } = useQuery({
    queryKey: ['machines', user?.societyId],
    queryFn: async () => {
      const res = await machineService.getMachines({ limit: 100 });
      if (Array.isArray(res?.data)) cacheMachines(res.data).catch(() => {});
      return res;
    },
    enabled: isOnline,
    refetchInterval: 15000,
  });

  const { data: bookingsData, isLoading: bookingsLoading, refetch: refetchBookings } = useQuery({
    queryKey: ['my-bookings-active'],
    queryFn: async () => {
      const res = await bookingService.getMyBookings({ limit: 100 });
      if (Array.isArray(res?.data)) cacheBookings(res.data).catch(() => {});
      return res;
    },
    enabled: isOnline,
    refetchInterval: 15000,
  });

  const machines = machinesData?.data || cachedMachines || [];
  const totalMachinesCount = machinesData?.meta?.total ?? machines.length;
  const availableMachinesCount =
    machinesData?.meta?.statusCounts?.AVAILABLE ??
    machines.filter((m) => m.status === 'AVAILABLE').length;

  const activeBookings = (bookingsData?.data || cachedBookings || [])
    .filter((b) => ['HOLD', 'CONFIRMED', 'IN_PROGRESS'].includes(b.status));
  const activeBookingsCount = bookingsData?.meta?.activeCount ?? activeBookings.length;
  const bookings = activeBookings.slice(0, 6);

  const handleConfirm = async (booking) => {
    try {
      await bookingService.confirmBooking(booking._id);
      const uid = user?._id || user?.id;
      if (uid) clearActiveHold(uid).catch(() => {});
      toast.success('Booking confirmed!');
      refetchBookings();
      queryClient.invalidateQueries({ queryKey: ['my-active-hold'] });
      queryClient.invalidateQueries({ queryKey: ['machine-slots'] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
    } catch (err) {
      toast.error(err.message || 'Confirmation failed');
    }
  };

  const handleCancel = async (booking) => {
    try {
      await bookingService.cancelBooking(booking._id, 'Cancelled from dashboard');
      const uid = user?._id || user?.id;
      if (uid) clearActiveHold(uid).catch(() => {});
      toast.success('Booking cancelled');
      refetchBookings();
      queryClient.invalidateQueries({ queryKey: ['my-active-hold'] });
      queryClient.invalidateQueries({ queryKey: ['machine-slots'] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
    } catch (err) {
      toast.error(err.message || 'Cancellation failed');
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            Welcome, {user?.firstName}!
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Track available washing machines and manage your laundry schedule.
          </p>
        </div>
        <Button icon={Plus} onClick={() => navigate('/book')}>
          Book New Slot
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatsCard
          title="Active Machines"
          value={availableMachinesCount}
          icon={WashingMachine}
          description={`${availableMachinesCount} of ${totalMachinesCount} available right now`}
        />
        <StatsCard
          title="Your Active Bookings"
          value={activeBookingsCount}
          icon={CalendarCheck}
          description="Upcoming 40-minute scheduled cycles"
        />
        <StatsCard
          title="Cycle Duration"
          value="40 Mins"
          icon={Clock}
          description="Wash + tumble dry per interval"
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-800">Your Upcoming Bookings</h2>
          <Button variant="ghost" size="sm" onClick={() => navigate('/my-bookings')}>
            View All
          </Button>
        </div>

        {bookingsLoading ? (
          <div className="p-8 flex justify-center"><Spinner /></div>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            title="No upcoming reservations"
            description="You don't have any confirmed bookings for today. Reserve an open slot in seconds."
            action={<Button size="sm" onClick={() => navigate('/book')}>Book Now</Button>}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {bookings.map((booking) => (
              <BookingCard
                key={booking._id}
                booking={booking}
                onConfirm={handleConfirm}
                onCancel={handleCancel}
              />
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-800">Live Machine Status</h2>
          <Button variant="ghost" size="sm" onClick={() => navigate('/machines')}>
            View All Machines
          </Button>
        </div>

        {machinesLoading && machines.length === 0 ? (
          <div className="p-8 flex justify-center"><Spinner /></div>
        ) : machines.length === 0 ? (
          <EmptyState
            icon={WashingMachine}
            title="No machines configured"
            description="No laundry machines found for your society."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {machines.map((machine) => (
              <MachineCard
                key={machine._id}
                machine={machine}
                onBook={(m) => navigate(`/book?machineId=${m._id}`)}
              />
            ))}
          </div>
        )}
      </div>

      <UsageAnalyticsSection />
    </div>
  );
}
