import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsService } from '../../services/maintenanceService';
import { useAuth } from '../../hooks/useAuth';
import { StatsCard } from '../../components/common/ControlsGroup';
import { UsageAnalyticsSection } from '../../components/common/UsageAnalyticsSection';
import { Card, CardHeader, CardTitle, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Feedback';
import { formatDate } from '../../lib/utils';
import { WashingMachine, Users, CalendarCheck, Wrench, AlertTriangle } from 'lucide-react';

export function AdminDashboardPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';

  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => analyticsService.getOverview(),
    refetchInterval: 15000,
  });

  const { data: faultyMachines = [] } = useQuery({
    queryKey: ['admin-faulty-machines'],
    queryFn: () => analyticsService.getFaultyMachines(),
    enabled: isSuperAdmin,
    refetchInterval: 30000,
  });

  if (overviewLoading) {
    return <div className="p-12 flex justify-center"><Spinner size="lg" /></div>;
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Admin Command Center</h1>
        <p className="text-sm text-slate-500 mt-1">
          Complete hostel laundry equipment utilization and resident scheduling metrics
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="Total Machines"
          value={overview?.totalMachines || 0}
          icon={WashingMachine}
          description={`${overview?.availableMachines || 0} available / ${overview?.inUseMachines || 0} in use`}
        />
        <StatsCard
          title="Active Bookings"
          value={overview?.activeBookings || 0}
          icon={CalendarCheck}
          description={`${overview?.completedBookings || 0} completed lifetime`}
        />
        <StatsCard
          title="Machines in Maint."
          value={overview?.maintenanceMachines || 0}
          icon={Wrench}
          description={`${overview?.activeMaintenanceTickets || 0} active / scheduled tickets`}
        />
        <StatsCard
          title="Registered Users"
          value={overview?.totalUsers || 0}
          icon={Users}
          description="Residents, staff, & operators"
        />
      </div>

      {isSuperAdmin && (
        <Card className={faultyMachines.length > 0 ? 'border-rose-300 bg-rose-50/30' : ''}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className={`w-5 h-5 ${faultyMachines.length > 0 ? 'text-rose-600' : 'text-slate-400'}`} />
              Faulty Machine Alerts (&gt;2 Maintenances in 7 Days)
            </CardTitle>
            <Badge variant={faultyMachines.length > 0 ? 'danger' : 'success'}>
              {faultyMachines.length > 0 ? `${faultyMachines.length} Flagged` : 'All Units Healthy'}
            </Badge>
          </CardHeader>
          <CardBody className="p-5">
            {faultyMachines.length === 0 ? (
              <p className="text-xs text-slate-500">
                No machines have exceeded 2 scheduled maintenances in the past 7 days.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {faultyMachines.map((fm) => (
                  <div
                    key={fm.machineId}
                    className="p-4 bg-white rounded-xl border border-rose-200 shadow-sm space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-800">
                        {fm.machineName} ({fm.machineCode})
                      </h4>
                      <Badge variant="danger">{fm.maintenanceCount}x / 7d</Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      {fm.hostelName} • {fm.facilityName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Status: <span className="font-semibold">{fm.currentStatus}</span> • Last scheduled:{' '}
                      {formatDate(fm.lastMaintenanceAt, 'MMM dd, hh:mm a')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      <UsageAnalyticsSection />
    </div>
  );
}
