import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsService } from '../../services/maintenanceService';
import { useAuth } from '../../hooks/useAuth';
import { Card, CardHeader, CardTitle, CardBody } from '../ui/Card';
import { Spinner } from '../ui/Feedback';
import { BarChart2, Clock } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

export function UsageAnalyticsSection() {
  const { user } = useAuth();

  const { data: trends = [], isLoading: trendsLoading } = useQuery({
    queryKey: ['analytics-trends', user?._id || user?.id, user?.societyId],
    queryFn: () => analyticsService.getBookingTrends(),
    enabled: Boolean(user),
    refetchInterval: 30000,
  });

  const { data: peakHours = [], isLoading: peakLoading } = useQuery({
    queryKey: ['analytics-peak-hours', user?._id || user?.id, user?.societyId],
    queryFn: () => analyticsService.getPeakHours(),
    enabled: Boolean(user),
    refetchInterval: 30000,
  });

  const formattedTrends = (trends || []).map((t) => ({
    date: t.date || t._id,
    total: t.total || 0,
  }));

  const formattedPeakHours = (peakHours || []).map((p) => ({
    hourLabel: `${String(p.hour).padStart(2, '0')}:00`,
    count: p.count || 0,
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart2 className="w-4 h-4 text-primary-600" />
            Daily Booking Trends
          </CardTitle>
          <span className="text-xs text-slate-400">IST (Last 30 Days)</span>
        </CardHeader>
        <CardBody className="p-4 h-64">
          {trendsLoading ? (
            <div className="h-full flex items-center justify-center"><Spinner /></div>
          ) : formattedTrends.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              No daily booking trends recorded yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={formattedTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="total" name="Bookings" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="w-4 h-4 text-indigo-600" />
            Peak Usage Hours
          </CardTitle>
          <span className="text-xs text-slate-400">IST Hourly Distribution</span>
        </CardHeader>
        <CardBody className="p-4 h-64">
          {peakLoading ? (
            <div className="h-full flex items-center justify-center"><Spinner /></div>
          ) : formattedPeakHours.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              No hourly usage data recorded yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={formattedPeakHours}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hourLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="count" name="Cycles" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
