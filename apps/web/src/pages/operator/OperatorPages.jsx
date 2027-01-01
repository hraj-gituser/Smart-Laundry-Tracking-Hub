import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { machineService } from '../../services/machineService';
import { bookingService } from '../../services/bookingService';
import { Card, CardHeader, CardTitle, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Feedback';
import { getStatusBadgeVariant } from '../../lib/utils';
import { UsageAnalyticsSection } from '../../components/common/UsageAnalyticsSection';
import { Play, CheckSquare, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';

export function OperatorDashboard() {
  const queryClient = useQueryClient();
  const { data: machinesData, isLoading, refetch } = useQuery({
    queryKey: ['operator-machines'],
    queryFn: () => machineService.getMachines({ limit: 100 }),
    refetchInterval: 15000,
  });

  const { data: bookingsData, refetch: refetchBookings } = useQuery({
    queryKey: ['operator-active-bookings'],
    queryFn: () => bookingService.listBookings({ limit: 100, status: 'CONFIRMED' }),
    refetchInterval: 15000,
  });

  const machines = machinesData?.data || [];
  const bookings = bookingsData?.data || [];

  const handleStartCycle = async (machineId) => {
    try {
      await machineService.updateStatus(machineId, 'IN_USE', 'Operator manual cycle start');
      toast.success('Machine cycle started (40 mins)');
      refetch();
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
    } catch (err) {
      toast.error(err.message || 'Failed to start cycle');
    }
  };

  const handleEndCycle = async (machineId) => {
    try {
      await machineService.updateStatus(machineId, 'AVAILABLE', 'Operator cycle completion override');
      toast.success('Machine marked available');
      refetch();
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
    } catch (err) {
      toast.error(err.message || 'Failed to reset machine');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Laundry Operator Control Board</h1>
          <p className="text-sm text-slate-500 mt-1">
            Physical laundry facility management, quick starts, and turnover control
          </p>
        </div>
        <Button variant="outline" size="sm" icon={RefreshCw} onClick={() => { refetch(); refetchBookings(); }}>
          Refresh Feeds
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {machines.map((m) => (
          <Card key={m._id} className="border-slate-200">
            <CardBody className="p-5 space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-semibold text-slate-800 text-base">{m.machineName}</h3>
                  <p className="text-xs text-slate-500">{m.facilityName} • {m.machineId}</p>
                </div>
                <Badge variant={getStatusBadgeVariant(m.status)}>{m.status}</Badge>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                {m.status === 'AVAILABLE' && (
                  <Button
                    size="sm"
                    className="w-full"
                    icon={Play}
                    onClick={() => handleStartCycle(m._id)}
                  >
                    Start 40-Min Cycle
                  </Button>
                )}

                {m.status === 'IN_USE' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    icon={CheckSquare}
                    onClick={() => handleEndCycle(m._id)}
                  >
                    Reset to Available
                  </Button>
                )}

                {m.status !== 'AVAILABLE' && m.status !== 'IN_USE' && (
                  <span className="text-xs text-slate-400 italic">In maintenance lock</span>
                )}
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      <UsageAnalyticsSection />
    </div>
  );
}
