import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingService } from '../../services/bookingService';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Spinner, EmptyState } from '../../components/ui/Feedback';
import { Pagination } from '../../components/ui/Controls';
import { formatDate, formatTime, getStatusBadgeVariant } from '../../lib/utils';
import { CalendarCheck, XCircle, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';

export function AdminBookingsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-bookings-all', page, statusFilter],
    queryFn: () =>
      bookingService.listBookings({
        page,
        limit: 10,
        status: statusFilter || undefined,
      }),
    refetchInterval: 15000,
  });

  const bookings = data?.data || [];
  const meta = data?.meta || { totalPages: 1 };

  const handleCancel = async (id) => {
    try {
      await bookingService.cancelBooking(id, 'Admin cancellation override');
      toast.success('Booking cancelled');
      refetch();
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
    } catch (err) {
      toast.error(err.message || 'Failed to cancel');
    }
  };

  const handleComplete = async (id) => {
    try {
      await bookingService.completeBooking(id);
      toast.success('Marked completed');
      refetch();
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
    } catch (err) {
      toast.error(err.message || 'Failed to complete');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Booking Management</h1>
          <p className="text-sm text-slate-500 mt-1">
            Global view of all resident holds, reservations, and execution logs
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:ring-primary-500"
        >
          <option value="">All Statuses</option>
          <option value="HOLD">HOLD</option>
          <option value="CONFIRMED">CONFIRMED</option>
          <option value="IN_PROGRESS">IN_PROGRESS</option>
          <option value="COMPLETED">COMPLETED</option>
          <option value="CANCELLED">CANCELLED</option>
        </select>
      </div>

      {isLoading ? (
        <div className="p-12 flex justify-center"><Spinner size="lg" /></div>
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No bookings recorded"
          description="Bookings created by residents will appear here."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-slate-500 text-left font-semibold text-xs uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3.5">Resident</th>
                <th className="px-6 py-3.5">Machine</th>
                <th className="px-6 py-3.5">Slot Date & Time</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bookings.map((b) => (
                <tr key={b._id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-6 py-4">
                    <p className="font-semibold text-slate-800">
                      {b.userId?.firstName} {b.userId?.lastName}
                    </p>
                    <p className="text-xs text-slate-400">{b.userId?.email}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-medium text-slate-700">{b.machineId?.machineName}</p>
                    <p className="text-xs text-slate-400 font-mono">{b.machineId?.machineId}</p>
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    <p>{formatDate(b.slotDate)}</p>
                    <p className="text-xs text-slate-400">{formatTime(b.slotStart)} - {formatTime(b.slotEnd)}</p>
                  </td>
                  <td className="px-6 py-4">
                    <Badge variant={getStatusBadgeVariant(b.status)}>{b.status}</Badge>
                  </td>
                  <td className="px-6 py-4 text-right space-x-2">
                    {b.status === 'IN_PROGRESS' && (
                      <Button size="sm" variant="secondary" onClick={() => handleComplete(b._id)}>
                        Complete
                      </Button>
                    )}
                    {['HOLD', 'CONFIRMED'].includes(b.status) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-600 hover:bg-rose-50"
                        onClick={() => handleCancel(b._id)}
                      >
                        Cancel
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={page} totalPages={meta.totalPages} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
