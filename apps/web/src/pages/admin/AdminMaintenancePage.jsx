import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { maintenanceService } from '../../services/maintenanceService';
import { machineService } from '../../services/machineService';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';
import { Spinner, EmptyState } from '../../components/ui/Feedback';
import { formatDate, getStatusBadgeVariant } from '../../lib/utils';
import { Wrench, Plus, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';

export function AdminMaintenancePage() {
  const queryClient = useQueryClient();
  const [createModal, setCreateModal] = useState(false);
  const [machineId, setMachineId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [scheduledStart, setScheduledStart] = useState('');
  const [scheduledEnd, setScheduledEnd] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: ticketsData, isLoading, refetch } = useQuery({
    queryKey: ['admin-maintenance'],
    queryFn: () => maintenanceService.getTickets({ limit: 100 }),
    refetchInterval: 15000,
  });

  const { data: machinesData } = useQuery({
    queryKey: ['admin-machines-selection'],
    queryFn: () => machineService.getMachines({ limit: 100 }),
  });
 
  const tickets = ticketsData?.data || [];
  const machines = machinesData?.data || [];

  const invalidateMaintenanceQueries = () => {
    refetch();
    queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    queryClient.invalidateQueries({ queryKey: ['admin-machines'] });
    queryClient.invalidateQueries({ queryKey: ['admin-machines-selection'] });
    queryClient.invalidateQueries({ queryKey: ['machines'] });
    queryClient.invalidateQueries({ queryKey: ['machines-list'] });
    queryClient.invalidateQueries({ queryKey: ['machines-all'] });
    queryClient.invalidateQueries({ queryKey: ['operator-machines'] });
    queryClient.invalidateQueries({ queryKey: ['staff-maintenance-tasks'] });
    queryClient.invalidateQueries({ queryKey: ['machine-details'] });
    queryClient.invalidateQueries({ queryKey: ['machine-slots'] });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (new Date(scheduledEnd) <= new Date(scheduledStart)) {
      toast.error('End datetime must be after start datetime');
      return;
    }
    setSaving(true);
    try {
      const res = await maintenanceService.createTicket({
        machineId,
        title,
        description,
        priority,
        scheduledStart: new Date(scheduledStart).toISOString(),
        scheduledEnd: new Date(scheduledEnd).toISOString(),
      });

      if (res?.bookingConflicts?.length > 0) {
        toast(`Scheduled, but conflicts with ${res.bookingConflicts.length} active bookings!`, {
          icon: '⚠️',
          duration: 6000,
        });
      } else {
        toast.success('Maintenance window scheduled!');
      }

      setCreateModal(false);
      setMachineId('');
      setTitle('');
      setDescription('');
      setPriority('medium');
      setScheduledStart('');
      setScheduledEnd('');
      invalidateMaintenanceQueries();
    } catch (err) {
      toast.error(err.message || 'Scheduling failed');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async (id) => {
    try {
      await maintenanceService.updateTicket(id, { status: 'COMPLETED' });
      toast.success('Ticket marked completed');
      invalidateMaintenanceQueries();
    } catch (err) {
      toast.error(err.message || 'Failed to complete ticket');
    }
  };

  const handleCancelTicket = async (id) => {
    try {
      await maintenanceService.updateTicket(id, { status: 'CANCELLED' });
      toast.success('Maintenance window cancelled');
      invalidateMaintenanceQueries();
    } catch (err) {
      toast.error(err.message || 'Failed to cancel ticket');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Maintenance & Fault Hub</h1>
          <p className="text-sm text-slate-500 mt-1">
            Schedule repairs, block faulty machines, and track technician resolutions
          </p>
        </div>
        <Button icon={Plus} onClick={() => setCreateModal(true)}>
          Schedule Maintenance
        </Button>
      </div>

      {isLoading ? (
        <div className="p-12 flex justify-center"><Spinner size="lg" /></div>
      ) : tickets.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No maintenance tickets"
          description="Hardware tickets and scheduled maintenance will appear here."
          action={<Button onClick={() => setCreateModal(true)}>Schedule Maintenance</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tickets.map((t) => (
            <div key={t._id} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between">
                  <Badge variant={getStatusBadgeVariant(t.status)}>{t.status}</Badge>
                  <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                    t.priority === 'critical' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'
                  }`}>
                    {t.priority}
                  </span>
                </div>
                <h3 className="font-semibold text-slate-800 mt-3 text-base">{t.title}</h3>
                <p className="text-xs text-primary-600 font-medium mt-0.5">
                  {t.machineId?.machineName} ({t.machineId?.machineId})
                </p>
                <p className="text-xs text-slate-600 mt-2 line-clamp-3">{t.description}</p>
                <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-400">
                  <p>Start: {formatDate(t.scheduledStart, 'MMM dd, hh:mm a')}</p>
                  <p>End: {formatDate(t.scheduledEnd, 'MMM dd, hh:mm a')}</p>
                </div>
              </div>

              {t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && (
                <div className="mt-4 pt-3 border-t border-slate-100 flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    icon={CheckCircle}
                    onClick={() => handleComplete(t._id)}
                  >
                    Mark Resolved
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-600 hover:bg-rose-50"
                    onClick={() => handleCancelTicket(t._id)}
                  >
                    Cancel
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Schedule Modal */}
      <Modal isOpen={createModal} onClose={() => setCreateModal(false)} title="Schedule Maintenance Window">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Target Machine</label>
            <select
              value={machineId}
              onChange={(e) => setMachineId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm bg-white"
              required
            >
              <option value="">Select a machine...</option>
              {machines.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.machineName} ({m.facilityName})
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Ticket Title"
            placeholder="e.g. Pump cleaning and hose inspection"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm bg-white"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Details & Work Required</label>
            <textarea
              rows={3}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Start Datetime"
              type="datetime-local"
              value={scheduledStart}
              onChange={(e) => setScheduledStart(e.target.value)}
              required
            />
            <Input
              label="End Datetime"
              type="datetime-local"
              value={scheduledEnd}
              onChange={(e) => setScheduledEnd(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateModal(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Lock Maintenance Schedule</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
