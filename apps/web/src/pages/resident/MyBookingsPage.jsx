import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingService } from '../../services/bookingService';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useAuth } from '../../hooks/useAuth';
import { cacheBookings, getCachedBookings, clearActiveHold } from '../../lib/db';
import { BookingCard } from '../../components/common/BookingCard';
import { Spinner, EmptyState } from '../../components/ui/Feedback';
import { Pagination } from '../../components/ui/Controls';
import { CalendarCheck, Filter } from 'lucide-react';
import toast from 'react-hot-toast';

export function MyBookingsPage() {
  const isOnline = useOnlineStatus();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [offlineBookings, setOfflineBookings] = useState([]);

  useEffect(() => {
    getCachedBookings().then(setOfflineBookings);
  }, []);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['my-bookings-all', page, statusFilter],
    queryFn: async () => {
      const res = await bookingService.getMyBookings({
        page,
        limit: 8,
        status: statusFilter || undefined,
      });
      if (page === 1 && !statusFilter && Array.isArray(res?.data)) {
        cacheBookings(res.data).catch(() => {});
      }
      return res;
    },
    enabled: isOnline,
    refetchInterval: 15000,
  });

  const bookings =
    data?.data ||
    (statusFilter ? offlineBookings.filter((b) => b.status === statusFilter) : offlineBookings) ||
    [];
  const meta = data?.meta || { totalPages: 1 };

  const handleConfirm = async (booking) => {
    try {
      await bookingService.confirmBooking(booking._id);
      const uid = user?._id || user?.id;
      if (uid) clearActiveHold(uid).catch(() => {});
      toast.success('Booking confirmed!');
      queryClient.invalidateQueries({ queryKey: ['my-active-hold'] });
      queryClient.invalidateQueries({ queryKey: ['machine-slots'] });
      refetch();
    } catch (err) {
      toast.error(err.message || 'Confirmation failed');
    }
  };

  const handleCancel = async (booking) => {
    try {
      await bookingService.cancelBooking(booking._id, 'Resident requested cancellation');
      const uid = user?._id || user?.id;
      if (uid) clearActiveHold(uid).catch(() => {});
      toast.success('Booking cancelled');
      queryClient.invalidateQueries({ queryKey: ['my-active-hold'] });
      queryClient.invalidateQueries({ queryKey: ['machine-slots'] });
      refetch();
    } catch (err) {
      toast.error(err.message || 'Cancellation failed');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Booking History</h1>
          <p className="text-sm text-slate-500 mt-1">
            Review past, active, and holding reservations
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:ring-primary-500"
          >
            <option value="">All Statuses</option>
            <option value="HOLD">Hold</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="EXPIRED">Expired</option>
          </select>
        </div>
      </div>

      {isLoading && bookings.length === 0 ? (
        <div className="p-12 flex justify-center"><Spinner size="lg" /></div>
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No bookings found"
          description="You haven't made any bookings matching the selected criteria."
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {bookings.map((booking) => (
              <BookingCard
                key={booking._id}
                booking={booking}
                onConfirm={handleConfirm}
                onCancel={handleCancel}
              />
            ))}
          </div>

          <Pagination
            page={page}
            totalPages={meta.totalPages}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
