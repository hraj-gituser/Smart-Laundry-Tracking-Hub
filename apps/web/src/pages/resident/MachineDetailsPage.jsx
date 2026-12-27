import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { machineService } from '../../services/machineService';
import { Card, CardHeader, CardTitle, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Spinner, EmptyState } from '../../components/ui/Feedback';
import { useCountdown } from '../../hooks/useCountdown';
import { formatDate, getStatusBadgeVariant } from '../../lib/utils';
import {
  ArrowLeft,
  Wrench,
  WashingMachine,
  AlertTriangle,
  Clock,
  Calendar,
  History,
  ArrowRight,
  LayoutDashboard,
} from 'lucide-react';

export function MachineDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['machine-details', id],
    queryFn: () => machineService.getMachineDetails(id),
    enabled: !!id,
    refetchInterval: 15000,
    retry: false,
  });

  const machine = data?.machine;
  const accessible = data?.accessible ?? true;
  const isUnderMaintenance = data?.isUnderMaintenance ?? false;
  const maintenanceMessage = data?.maintenanceMessage;
  const activeMaintenance = data?.activeMaintenance;
  const upcomingMaintenance = data?.upcomingMaintenance || [];
  const recentHistory = data?.recentHistory || [];
  const activeBooking = data?.activeBooking;
  const alternativeMachines = data?.alternativeMachines || [];

  const { formatted: remainingTime, isExpired } = useCountdown(
    machine?.expectedCompletionTime || activeBooking?.slotEnd
  );

  if (isLoading) {
    return (
      <div className="p-16 flex justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (isError || !machine) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => navigate('/machines')}>
          Back to Machines
        </Button>
        <EmptyState
          icon={WashingMachine}
          title="Machine details unavailable"
          description={error?.message || 'The requested machine could not be found or you do not have access.'}
          action={
            <div className="flex gap-2">
              <Button size="sm" onClick={() => navigate('/machines')}>
                Browse Machines
              </Button>
              <Button size="sm" variant="secondary" onClick={() => navigate('/dashboard')}>
                Dashboard
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => navigate('/machines')}>
          Back to Machines
        </Button>
        <Button variant="secondary" size="sm" icon={LayoutDashboard} onClick={() => navigate('/dashboard')}>
          Dashboard
        </Button>
      </div>

      {/* Prominent Maintenance / Out-of-Service Notice */}
      {(!accessible || isUnderMaintenance) && (
        <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/90 p-6 shadow-sm space-y-4">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-rose-100 text-rose-600 rounded-xl shrink-0">
              <Wrench className="w-7 h-7" />
            </div>
            <div className="space-y-2 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-rose-900">
                  Machine Unavailable — {machine.status.replace('_', ' ')}
                </h2>
                <Badge variant="danger">{machine.status.replace('_', ' ')}</Badge>
              </div>
              <p className="text-sm font-medium text-rose-800 leading-relaxed">
                {maintenanceMessage ||
                  "Sorry!! This machine is under maintenance and you can't access it right now. Please use the other machines for now if available. Sorry for the inconvenience caused."}
              </p>
            </div>
          </div>

          {activeMaintenance && (
            <div className="bg-white/90 rounded-xl border border-rose-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
              <div>
                <p className="text-slate-400 uppercase font-semibold tracking-wider text-[10px]">
                  Maintenance Issue
                </p>
                <p className="font-semibold text-slate-800 mt-0.5">{activeMaintenance.title}</p>
                {activeMaintenance.description && (
                  <p className="text-slate-600 mt-1">{activeMaintenance.description}</p>
                )}
              </div>
              <div className="space-y-1">
                <p className="text-slate-400 uppercase font-semibold tracking-wider text-[10px]">
                  Schedule & Priority
                </p>
                <p>
                  <strong>Started:</strong> {formatDate(activeMaintenance.scheduledStart, 'MMM dd, yyyy hh:mm a')}
                </p>
                <p>
                  <strong>Expected End:</strong> {formatDate(activeMaintenance.scheduledEnd, 'MMM dd, yyyy hh:mm a')}
                </p>
                <p>
                  <strong>Priority:</strong>{' '}
                  <span className="uppercase font-semibold">{activeMaintenance.priority}</span>
                </p>
              </div>
            </div>
          )}

          {/* Suggest available alternative machines */}
          <div className="pt-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-rose-800 mb-2">
              {alternativeMachines.length > 0
                ? 'Other Available Machines You Can Use Right Now'
                : 'Alternative Machines'}
            </h3>
            {alternativeMachines.length === 0 ? (
              <p className="text-xs text-rose-700">
                No other machines are currently marked available in this society. Please check back shortly.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {alternativeMachines.map((alt) => (
                  <div
                    key={alt._id}
                    className="bg-white rounded-xl border border-emerald-200 p-3.5 flex items-center justify-between gap-2 shadow-sm"
                  >
                    <div>
                      <p className="font-semibold text-sm text-slate-800">{alt.machineName}</p>
                      <p className="text-xs text-slate-500">
                        {alt.facilityName} • {alt.capacity}kg
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => navigate(`/book?machineId=${alt._id}`)}
                      icon={ArrowRight}
                    >
                      Book
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Machine Summary Card */}
      <Card>
        <CardBody className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className={`p-4 rounded-2xl ${
                  isUnderMaintenance
                    ? 'bg-rose-50 text-rose-600'
                    : machine.status === 'IN_USE'
                    ? 'bg-primary-50 text-primary-600'
                    : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                <WashingMachine className="w-8 h-8" />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-2xl font-bold text-slate-800">{machine.machineName}</h1>
                  <Badge variant={getStatusBadgeVariant(machine.status)}>
                    {machine.status.replace('_', ' ')}
                  </Badge>
                </div>
                <p className="text-sm text-slate-500 mt-1">
                  ID: <span className="font-mono">{machine.machineId}</span> • {machine.facilityName} •{' '}
                  {machine.capacity}kg Capacity
                  {machine.societyId?.name ? ` • ${machine.societyId.name}` : ''}
                </p>
              </div>
            </div>

            {accessible && !isUnderMaintenance && (
              <Button icon={Calendar} onClick={() => navigate(`/book?machineId=${machine._id}`)}>
                Book 40-Min Slot
              </Button>
            )}
          </div>

          {machine.status === 'IN_USE' && !isExpired && (
            <div className="mt-5 p-4 rounded-xl bg-primary-50 border border-primary-100 flex items-center justify-between">
              <div className="flex items-center gap-2 text-primary-800 text-sm font-medium">
                <Clock className="w-4 h-4 text-primary-600" />
                <span>Wash + Dry cycle currently running</span>
              </div>
              <span className="font-mono font-bold text-primary-700 text-sm">{remainingTime} left</span>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Upcoming Maintenance Windows */}
      {upcomingMaintenance.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-800">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Upcoming Scheduled Maintenance
            </CardTitle>
          </CardHeader>
          <CardBody className="p-5 space-y-3">
            {upcomingMaintenance.map((m) => (
              <div
                key={m._id}
                className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div>
                  <p className="font-semibold">{m.title}</p>
                  <p className="text-amber-700">{m.description}</p>
                </div>
                <div className="text-right font-mono shrink-0">
                  <p>{formatDate(m.scheduledStart, 'MMM dd, hh:mm a')}</p>
                  <p>→ {formatDate(m.scheduledEnd, 'MMM dd, hh:mm a')}</p>
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      {/* Recent Status History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            Recent Status History
          </CardTitle>
        </CardHeader>
        <CardBody className="p-5">
          {recentHistory.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-4">No status transitions recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentHistory.map((h) => (
                <div key={h._id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Badge variant={getStatusBadgeVariant(h.newStatus)}>{h.newStatus}</Badge>
                    <span className="text-slate-700 font-medium">{h.reason || 'Status updated'}</span>
                  </div>
                  <span className="text-slate-400 font-mono">
                    {formatDate(h.timestamp, 'MMM dd, yyyy hh:mm a')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
