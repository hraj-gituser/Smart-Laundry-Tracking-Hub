import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { machineService } from '../../services/machineService';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { cacheMachines, getCachedMachines } from '../../lib/db';
import { MachineCard } from '../../components/common/MachineCard';
import { SearchInput } from '../../components/ui/Controls';
import { Spinner, EmptyState } from '../../components/ui/Feedback';
import { WashingMachine, Filter } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import toast from 'react-hot-toast';

export function MachinesPage() {
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [faultMachine, setFaultMachine] = useState(null);
  const [faultTitle, setFaultTitle] = useState('');
  const [faultDesc, setFaultDesc] = useState('');
  const [reporting, setReporting] = useState(false);
  const [offlineMachines, setOfflineMachines] = useState([]);

  useEffect(() => {
    getCachedMachines().then(setOfflineMachines);
  }, []);

  const { data, isLoading } = useQuery({
    queryKey: ['machines-list', search, statusFilter],
    queryFn: async () => {
      const res = await machineService.getMachines({
        limit: 100,
        search: search || undefined,
        status: statusFilter || undefined,
      });
      if (!search && !statusFilter && Array.isArray(res?.data)) {
        cacheMachines(res.data).catch(() => {});
      }
      return res;
    },
    enabled: isOnline,
    refetchInterval: 15000,
  });

  const machines = data?.data || offlineMachines || [];

  const handleReportFault = async (e) => {
    e.preventDefault();
    if (!faultTitle || !faultDesc) return;

    setReporting(true);
    try {
      await machineService.reportFault(faultMachine._id, {
        title: faultTitle,
        description: faultDesc,
        priority: 'medium',
      });
      toast.success('Fault complaint sent to Hostel Admin & Super Admin');
      setFaultMachine(null);
      setFaultTitle('');
      setFaultDesc('');
      queryClient.invalidateQueries({ queryKey: ['machines-list'] });
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machines-all'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-machines'] });
      queryClient.invalidateQueries({ queryKey: ['admin-maintenance'] });
      queryClient.invalidateQueries({ queryKey: ['staff-maintenance-tasks'] });
    } catch (err) {
      toast.error(err.message || 'Failed to submit report');
    } finally {
      setReporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Laundry Machines</h1>
        <p className="text-sm text-slate-500 mt-1">
          Real-time availability, specifications, and cycle monitoring
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search by name or ID (e.g. WD-A-001)..."
        />

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg px-3 py-2 focus:ring-primary-500 focus:border-primary-500"
          >
            <option value="">All Statuses</option>
            <option value="AVAILABLE">Available</option>
            <option value="IN_USE">In Use</option>
            <option value="MAINTENANCE">Maintenance</option>
            <option value="OUT_OF_SERVICE">Out of Service</option>
          </select>
        </div>
      </div>

      {isLoading && machines.length === 0 ? (
        <div className="p-12 flex justify-center"><Spinner size="lg" /></div>
      ) : machines.length === 0 ? (
        <EmptyState
          icon={WashingMachine}
          title="No machines found"
          description="Try adjusting your search criteria or filter options."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {machines.map((machine) => (
            <MachineCard
              key={machine._id}
              machine={machine}
              onBook={(m) => navigate(`/book?machineId=${m._id}`)}
              onReportFault={(m) => setFaultMachine(m)}
            />
          ))}
        </div>
      )}

      {/* Fault Report Modal */}
      <Modal
        isOpen={!!faultMachine}
        onClose={() => setFaultMachine(null)}
        title={`Report Fault: ${faultMachine?.machineName}`}
      >
        <form onSubmit={handleReportFault} className="space-y-4">
          <Input
            label="Issue Summary"
            placeholder="e.g. Drum not spinning or strange noise"
            value={faultTitle}
            onChange={(e) => setFaultTitle(e.target.value)}
            required
          />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Detailed Description
            </label>
            <textarea
              rows={4}
              className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
              placeholder="Describe the issue in detail..."
              value={faultDesc}
              onChange={(e) => setFaultDesc(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFaultMachine(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={reporting} variant="danger">
              Submit Fault Ticket
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
