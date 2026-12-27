import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsService } from '../../services/maintenanceService';
import { StatsCard } from '../../components/common/ControlsGroup';
import { Card, CardHeader, CardTitle, CardBody } from '../../components/ui/Card';
import { Spinner } from '../../components/ui/Feedback';
import { WashingMachine, Users, CalendarCheck, Wrench, BarChart2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

export function AdminDashboardPage() {
  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => analyticsService.getOverview(),
    refetchInterval: 15000,
  });

  const { data: trends } = useQuery({
    queryKey: ['admin-trends'],
    queryFn: () => analyticsService.getBookingTrends(),
    refetchInterval: 30000,
  });

  const { data: peakHours } = useQuery({
    queryKey: ['admin-peak-hours'],
    queryFn: () => analyticsService.getPeakHours(),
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

    </div>
  );
}
