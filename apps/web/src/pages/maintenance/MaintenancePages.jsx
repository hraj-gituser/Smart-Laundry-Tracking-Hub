import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { maintenanceService } from '../../services/maintenanceService';
import { Card, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Spinner, EmptyState } from '../../components/ui/Feedback';
import { formatDate, getStatusBadgeVariant } from '../../lib/utils';
import { UsageAnalyticsSection } from '../../components/common/UsageAnalyticsSection';
import { Wrench, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';

export function MaintenanceStaffPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['staff-maintenance-tasks'],
    queryFn: () => maintenanceService.getTickets({ limit: 100 }),
    refetchInterval: 15000,
  });

  const tickets = data?.data || [];

  const handleResolve = async (id) => {
    try {
      await maintenanceService.updateTicket(id, { status: 'COMPLETED' });
      toast.success('Task marked completed and machine returned to service!');
      refetch();
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-machines'] });
      queryClient.invalidateQueries({ queryKey: ['admin-maintenance'] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machines-list'] });
      queryClient.invalidateQueries({ queryKey: ['machines-all'] });
      queryClient.invalidateQueries({ queryKey: ['operator-machines'] });
      queryClient.invalidateQueries({ queryKey: ['machine-slots'] });
    } catch (err) {
      toast.error(err.message || 'Failed to update task');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Technician Maintenance Desk</h1>
        <p className="text-sm text-slate-500 mt-1">
          Hardware inspections, repairs, and fault diagnosis tasks
        </p>
      </div>

      {isLoading ? (
        <div className="p-12 flex justify-center"><Spinner size="lg" /></div>
      ) : tickets.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="All machines healthy"
          description="There are currently no open work orders or reported faults."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tickets.map((t) => (
            <Card key={t._id}>
              <CardBody className="p-5 flex flex-col justify-between h-full">
                <div>
                  <div className="flex justify-between items-start">
                    <Badge variant={getStatusBadgeVariant(t.status)}>{t.status}</Badge>
                    <span className="text-[10px] uppercase font-bold text-slate-500">
                      Priority: {t.priority}
                    </span>
                  </div>
                  <h3 className="font-semibold text-slate-800 text-base mt-2">{t.title}</h3>
                  <p className="text-xs text-primary-600 font-medium">
                    {t.machineId?.machineName} ({t.machineId?.machineId})
                  </p>
                  <p className="text-xs text-slate-600 mt-2">{t.description}</p>
                  {t.scheduledStart && (
                    <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                      <p>Start: {formatDate(t.scheduledStart, 'MMM dd, hh:mm a')}</p>
                      <p>End: {formatDate(t.scheduledEnd, 'MMM dd, hh:mm a')}</p>
                    </div>
                  )}
                </div>

                {t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && (
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <Button
                      size="sm"
                      className="w-full"
                      icon={CheckCircle2}
                      onClick={() => handleResolve(t._id)}
                    >
                      Complete Repair & Release Unit
                    </Button>
                  </div>
                )}
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <UsageAnalyticsSection />
    </div>
  );
}
