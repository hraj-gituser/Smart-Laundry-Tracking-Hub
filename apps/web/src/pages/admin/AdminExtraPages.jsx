import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../../lib/api';
import { Card, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Feedback';
import { formatDate } from '../../lib/utils';
import { Users } from 'lucide-react';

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
  const { data, isLoading } = useQuery({
    queryKey: ['admin-societies-list'],
    queryFn: async () => {
      const res = await api.get('/societies', { params: { limit: 100 } });
      return res;
    },
    refetchInterval: 15000,
  });

  const societies = Array.isArray(data?.data) ? data.data : data?.data?.societies || [];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Societies & Hostels</h1>
        <p className="text-sm text-slate-500 mt-1">
          Multi-tenant facilities, operating hours, and booking constraints
        </p>
      </div>

      {isLoading ? (
        <div className="p-12 flex justify-center"><Spinner size="lg" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {societies.map((s) => (
            <Card key={s._id}>
              <CardBody className="p-6 space-y-3">
                <h3 className="text-lg font-bold text-slate-800">{s.name}</h3>
                <p className="text-xs text-slate-500">{s.address}, {s.city}, {s.state}</p>
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                  <p><strong>Service Schedule:</strong> 24 Hours (40-min cycles)</p>
                  <p><strong>Advance Window:</strong> {s.maxAdvanceBookingDays} Days</p>
                  <p><strong>Facilities:</strong> {s.facilities?.map((f) => (typeof f === 'string' ? f : f.name)).join(', ') || 'Main Laundry'}</p>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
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
