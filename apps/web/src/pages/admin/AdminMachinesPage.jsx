import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { machineService } from '../../services/machineService';
import { societyService } from '../../services/maintenanceService';
import { useAuth } from '../../hooks/useAuth';
import { Card, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';
import { Spinner, EmptyState } from '../../components/ui/Feedback';
import { getStatusBadgeVariant } from '../../lib/utils';
import { Plus, WashingMachine, Wrench, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';

export function AdminMachinesPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';
  const queryClient = useQueryClient();

  const [createModal, setCreateModal] = useState(false);
  const [statusModalMachine, setStatusModalMachine] = useState(null);
  const [newStatus, setNewStatus] = useState('AVAILABLE');
  const [statusReason, setStatusReason] = useState('');

  // New machine form
  const [societyId, setSocietyId] = useState('');
  const [machineId, setMachineId] = useState('');
  const [machineName, setMachineName] = useState('');
  const [facilityName, setFacilityName] = useState('');
  const [capacity, setCapacity] = useState('8');
  const [saving, setSaving] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-machines'],
    queryFn: () => machineService.getMachines({ limit: 100 }),
    refetchInterval: 15000,
  });

  const { data: societiesRes } = useQuery({
    queryKey: ['admin-societies-select'],
    queryFn: () => societyService.getSocieties({ limit: 100 }),
    enabled: isSuperAdmin,
  });

  const machines = data?.data || [];
  const societies = Array.isArray(societiesRes?.data)
    ? societiesRes.data
    : societiesRes?.data?.societies || [];

  useEffect(() => {
    if (isSuperAdmin && !societyId && societies.length > 0) {
      setSocietyId(societies[0]._id);
    }
  }, [isSuperAdmin, societyId, societies]);

  const handleCreateMachine = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await machineService.createMachine({
        ...(isSuperAdmin && societyId ? { societyId } : {}),
        machineId,
        machineName,
        facilityName,
        capacity: Number(capacity),
        machineType: 'washer_dryer',
      });
      toast.success('Machine provisioned!');
      setCreateModal(false);
      setMachineId('');
      setMachineName('');
      setFacilityName('');
      refetch();
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machines-list'] });
      queryClient.invalidateQueries({ queryKey: ['machines-all'] });
    } catch (err) {
      toast.error(err.message || 'Creation failed');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!statusModalMachine) return;
    setSaving(true);
    try {
      await machineService.updateStatus(statusModalMachine._id, newStatus, statusReason);
      toast.success(`Machine status updated to ${newStatus}`);
      setStatusModalMachine(null);
      setStatusReason('');
      refetch();
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-maintenance'] });
      queryClient.invalidateQueries({ queryKey: ['staff-maintenance-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['operator-machines'] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machines-list'] });
      queryClient.invalidateQueries({ queryKey: ['machines-all'] });
      queryClient.invalidateQueries({ queryKey: ['machine-details'] });
      queryClient.invalidateQueries({ queryKey: ['machine-slots'] });
    } catch (err) {
      toast.error(err.message || 'Status transition failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Machine Fleet Management</h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure, inspect, and enforce lifecycle transitions for all washing/drying units
          </p>
        </div>
        <Button icon={Plus} onClick={() => setCreateModal(true)}>
          Add New Machine
        </Button>
      </div>

      {isLoading ? (
        <div className="p-12 flex justify-center"><Spinner size="lg" /></div>
      ) : machines.length === 0 ? (
        <EmptyState
          icon={WashingMachine}
          title="No machines configured"
          description="Provision your first laundry unit to begin taking reservations."
          action={<Button onClick={() => setCreateModal(true)}>Add Machine</Button>}
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-slate-500 text-left font-semibold text-xs uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3.5">Machine</th>
                <th className="px-6 py-3.5">Identifier</th>
                <th className="px-6 py-3.5">Facility Room</th>
                <th className="px-6 py-3.5">Capacity</th>
                <th className="px-6 py-3.5">Current Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {machines.map((m) => (
                <tr key={m._id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-6 py-4 font-semibold text-slate-800">{m.machineName}</td>
                  <td className="px-6 py-4 font-mono text-xs text-slate-500">{m.machineId}</td>
                  <td className="px-6 py-4 text-slate-600">{m.facilityName}</td>
                  <td className="px-6 py-4 text-slate-600">{m.capacity} kg</td>
                  <td className="px-6 py-4">
                    <Badge variant={getStatusBadgeVariant(m.status)}>{m.status}</Badge>
                  </td>
                  <td className="px-6 py-4 text-right space-x-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => navigate(`/machines/${m._id}`)}
                    >
                      Details
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setStatusModalMachine(m);
                        setNewStatus(m.status);
                      }}
                    >
                      Status Override
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Machine Modal */}
      <Modal isOpen={createModal} onClose={() => setCreateModal(false)} title="Add New Machine">
        <form onSubmit={handleCreateMachine} className="space-y-4">
          {isSuperAdmin && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Society / Hostel</label>
              <select
                value={societyId}
                onChange={(e) => setSocietyId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-2.5 text-sm bg-white"
                required
              >
                <option value="">Select a society...</option>
                {societies.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.city})
                  </option>
                ))}
              </select>
            </div>
          )}
          <Input
            label="Machine Unique ID"
            placeholder="e.g. WD-A-005"
            value={machineId}
            onChange={(e) => setMachineId(e.target.value)}
            required
          />
          <Input
            label="Display Name"
            placeholder="e.g. Front Load Commercial 5"
            value={machineName}
            onChange={(e) => setMachineName(e.target.value)}
            required
          />
          <Input
            label="Facility / Laundry Room"
            placeholder="e.g. Block A Laundry"
            value={facilityName}
            onChange={(e) => setFacilityName(e.target.value)}
            required
          />
          <Input
            label="Load Capacity (kg)"
            type="number"
            min="1"
            max="50"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateModal(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Provision Machine</Button>
          </div>
        </form>
      </Modal>

      {/* Status Override Modal */}
      <Modal
        isOpen={!!statusModalMachine}
        onClose={() => setStatusModalMachine(null)}
        title={`Status Control: ${statusModalMachine?.machineName}`}
      >
        <form onSubmit={handleUpdateStatus} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Target Status</label>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm bg-white"
            >
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
              <option value="OUT_OF_SERVICE">OUT_OF_SERVICE</option>
            </select>
          </div>
          <Input
            label="Reason for Manual Change"
            placeholder="e.g. Scheduled deep drum sanitization"
            value={statusReason}
            onChange={(e) => setStatusReason(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setStatusModalMachine(null)}>Cancel</Button>
            <Button type="submit" loading={saving}>Update Status</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
