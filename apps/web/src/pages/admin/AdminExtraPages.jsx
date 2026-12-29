import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../lib/api';
import { societyService } from '../../services/maintenanceService';
import { useAuth } from '../../hooks/useAuth';
import { Card, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Feedback';
import { formatDate } from '../../lib/utils';
import { Users, Plus, Building } from 'lucide-react';
import toast from 'react-hot-toast';

export function AdminUsersPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-users-list'],
    queryFn: async () => {
      const res = await api.get('/users', { params: { limit: 100 } });
      return res;
    },
    refetchInterval: 15000,
  });

  const users = Array.isArray(data?.data) ? data.data : data?.data?.users || [];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">User Directory & Roles</h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage resident permissions, operators, and maintenance staff
        </p>
      </div>

      {isLoading ? (
        <div className="p-12 flex justify-center"><Spinner size="lg" /></div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-slate-500 text-left font-semibold text-xs uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3.5">Name</th>
                <th className="px-6 py-3.5">Email</th>
                <th className="px-6 py-3.5">Assigned Role</th>
                <th className="px-6 py-3.5">Unit / Room</th>
                <th className="px-6 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u._id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-6 py-4 font-semibold text-slate-800">
                    {u.firstName} {u.lastName}
                  </td>
                  <td className="px-6 py-4 text-slate-600 font-mono text-xs">{u.email}</td>
                  <td className="px-6 py-4">
                    <Badge variant="primary">{u.role}</Badge>
                  </td>
                  <td className="px-6 py-4 text-slate-600">{u.unit || 'N/A'}</td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Active
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminSocietiesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isSuperAdmin = user?.role === 'super_admin';

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    city: '',
    state: '',
    zipCode: '',
    contactEmail: '',
    contactPhone: '',
    maxAdvanceBookingDays: 7,
    facilitiesText: 'Main Laundry Room',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['admin-societies-list'],
    queryFn: async () => {
      const res = await api.get('/societies', { params: { limit: 100 } });
      return res;
    },
    refetchInterval: 15000,
  });

  const societies = Array.isArray(data?.data) ? data.data : data?.data?.societies || [];

  const handleAddHostel = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const facilities = formData.facilitiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ name, floor: 'Ground' }));

      const payload = {
        name: formData.name.trim(),
        address: formData.address.trim(),
        city: formData.city.trim() || undefined,
        state: formData.state.trim() || undefined,
        zipCode: formData.zipCode.trim() || undefined,
        contactEmail: formData.contactEmail.trim() || undefined,
        contactPhone: formData.contactPhone.trim() || undefined,
        maxAdvanceBookingDays: Number(formData.maxAdvanceBookingDays) || 7,
        facilities: facilities.length > 0 ? facilities : [{ name: 'Main Laundry Room', floor: 'Ground' }],
      };

      await societyService.createSociety(payload);
      toast.success('Hostel added successfully');
      setIsAddModalOpen(false);
      setFormData({
        name: '',
        address: '',
        city: '',
        state: '',
        zipCode: '',
        contactEmail: '',
        contactPhone: '',
        maxAdvanceBookingDays: 7,
        facilitiesText: 'Main Laundry Room',
      });
      queryClient.invalidateQueries({ queryKey: ['admin-societies-list'] });
      queryClient.invalidateQueries({ queryKey: ['admin-societies-select'] });
      queryClient.invalidateQueries({ queryKey: ['public-societies'] });
    } catch (err) {
      toast.error(err.message || 'Failed to add hostel');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Hostels</h1>
          <p className="text-sm text-slate-500 mt-1">
            Registered hostels, multi-tenant facilities, and booking constraints
          </p>
        </div>
        {isSuperAdmin && (
          <Button icon={Plus} onClick={() => setIsAddModalOpen(true)}>
            Add Hostel
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="p-12 flex justify-center"><Spinner size="lg" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {societies.map((s) => (
            <Card key={s._id}>
              <CardBody className="p-6 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-primary-50 text-primary-600">
                      <Building className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-800">{s.name}</h3>
                      <p className="text-xs text-slate-500">
                        {[s.address, s.city, s.state, s.zipCode].filter(Boolean).join(', ')}
                      </p>
                    </div>
                  </div>
                  <Badge variant={s.isActive === false ? 'neutral' : 'success'}>
                    {s.isActive === false ? 'INACTIVE' : 'ACTIVE'}
                  </Badge>
                </div>
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                  <p><strong>Service Schedule:</strong> 24 Hours (40-min cycles)</p>
                  <p><strong>Advance Window:</strong> {s.maxAdvanceBookingDays} Days</p>
                  <p><strong>Facilities:</strong> {s.facilities?.map((f) => (typeof f === 'string' ? f : f.name)).join(', ') || 'Main Laundry'}</p>
                  {(s.contactEmail || s.contactPhone) && (
                    <p><strong>Contact:</strong> {[s.contactEmail, s.contactPhone].filter(Boolean).join(' • ')}</p>
                  )}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {isSuperAdmin && (
        <Modal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          title="Add New Hostel"
        >
          <form onSubmit={handleAddHostel} className="space-y-4">
            <Input
              label="Hostel Name"
              placeholder="e.g. Aryabhatta Hostel"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
            <Input
              label="Address"
              placeholder="e.g. Block C, IIT Campus Road"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="City"
                placeholder="e.g. Varanasi"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              />
              <Input
                label="State"
                placeholder="e.g. Uttar Pradesh"
                value={formData.state}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="ZIP / PIN Code"
                placeholder="e.g. 221005"
                value={formData.zipCode}
                onChange={(e) => setFormData({ ...formData, zipCode: e.target.value })}
              />
              <Input
                label="Advance Booking Window (Days)"
                type="number"
                min={1}
                max={30}
                value={formData.maxAdvanceBookingDays}
                onChange={(e) => setFormData({ ...formData, maxAdvanceBookingDays: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Contact Email"
                type="email"
                placeholder="hostel.admin@smartlaundry.com"
                value={formData.contactEmail}
                onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })}
              />
              <Input
                label="Contact Phone"
                placeholder="+91-9000000010"
                value={formData.contactPhone}
                onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
              />
            </div>
            <Input
              label="Laundry Facilities (comma-separated)"
              placeholder="Main Laundry Room, Block A Laundry"
              value={formData.facilitiesText}
              onChange={(e) => setFormData({ ...formData, facilitiesText: e.target.value })}
            />
            <div className="pt-2 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting}>
                Create Hostel
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function AdminAuditPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => {
      const res = await api.get('/audit', { params: { limit: 100 } });
      return res;
    },
    refetchInterval: 15000,
  });

  const logs = data?.data || [];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Administrative Audit Trail</h1>
        <p className="text-sm text-slate-500 mt-1">
          Immutable audit record of sensitive administrative and operational actions
        </p>
      </div>

      {isLoading ? (
        <div className="p-12 flex justify-center"><Spinner size="lg" /></div>
      ) : logs.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-xl border border-slate-200 text-slate-500">
          No audit entries logged yet.
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-slate-500 text-left font-semibold text-xs uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3.5">Timestamp</th>
                <th className="px-6 py-3.5">Action</th>
                <th className="px-6 py-3.5">Resource</th>
                <th className="px-6 py-3.5">User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-xs">
              {logs.map((l) => (
                <tr key={l._id}>
                  <td className="px-6 py-3 text-slate-500">{formatDate(l.timestamp, 'MMM dd, yyyy hh:mm a')}</td>
                  <td className="px-6 py-3 font-semibold text-primary-700">{l.action}</td>
                  <td className="px-6 py-3 text-slate-700">{l.resource}</td>
                  <td className="px-6 py-3 text-slate-600">{l.userId?.email || 'System'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
