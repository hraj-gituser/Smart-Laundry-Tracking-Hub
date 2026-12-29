import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationService } from '../../services/maintenanceService';
import { useAuth } from '../../hooks/useAuth';
import { Card, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Spinner, EmptyState } from '../../components/ui/Feedback';
import { formatDate } from '../../lib/utils';
import { Bell, CheckCheck, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';

export function NotificationsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['notifications-list'],
    queryFn: () => notificationService.getNotifications({ limit: 50 }),
    refetchInterval: 15000,
  });

  const notifications = data?.data || [];

  const syncNotifications = () => {
    refetch();
    queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
  };

  const handleMarkAsRead = async (id) => {
    try {
      await notificationService.markAsRead(id);
      syncNotifications();
    } catch (_err) {
      toast.error('Could not mark read');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      toast.success('All marked as read');
      syncNotifications();
    } catch (_err) {
      toast.error('Failed to mark all as read');
    }
  };

  const handleResolveComplaint = async (id) => {
    try {
      await notificationService.resolveComplaint(id);
      toast.success('Complaint marked as solved');
      syncNotifications();
    } catch (err) {
      toast.error(err.message || 'Could not mark complaint as solved');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Notifications</h1>
          <p className="text-sm text-slate-500 mt-1">
            Machine cycle alerts, fault complaints, and booking updates
          </p>
        </div>
        {notifications.length > 0 && (
          <Button variant="outline" size="sm" icon={CheckCheck} onClick={handleMarkAllRead}>
            Mark All Read
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="p-12 flex justify-center"><Spinner size="lg" /></div>
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="You will receive alerts here when your washing cycles finish, slots expire, or faults are reported."
        />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((notif) => {
            const isFault = notif.type === 'fault_reported';
            const isSolved = notif.data?.status === 'SOLVED';

            return (
              <Card
                key={notif._id}
                className={`transition-colors ${notif.isRead ? 'bg-white opacity-85' : 'bg-primary-50/20 border-primary-200'}`}
              >
                <CardBody className="p-4 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2 rounded-xl mt-0.5 ${
                        isFault && !isSolved
                          ? 'bg-rose-100 text-rose-600'
                          : notif.isRead
                            ? 'bg-slate-100 text-slate-500'
                            : 'bg-primary-100 text-primary-700'
                      }`}
                    >
                      {isFault ? <AlertTriangle className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-slate-800">{notif.title}</h4>
                        {isFault && (
                          <Badge variant={isSolved ? 'success' : 'danger'}>
                            {isSolved ? 'SOLVED' : 'OPEN COMPLAINT'}
                          </Badge>
                        )}
                        {isFault && notif.data?.priority && (
                          <Badge variant="neutral">{String(notif.data.priority).toUpperCase()}</Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{notif.message}</p>
                      {isFault && notif.data && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          {notif.data.societyName ? `Hostel: ${notif.data.societyName} • ` : ''}
                          {notif.data.facilityName ? `${notif.data.facilityName} • ` : ''}
                          {notif.data.reporterName ? `Reported by: ${notif.data.reporterName}` : ''}
                        </p>
                      )}
                      <span className="text-[11px] text-slate-400 mt-2 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDate(notif.createdAt, 'MMM dd, hh:mm a')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isFault && isAdmin && !isSolved && (
                      <Button
                        size="sm"
                        icon={CheckCircle2}
                        onClick={() => handleResolveComplaint(notif._id)}
                        className="text-xs"
                      >
                        Mark Solved
                      </Button>
                    )}
                    {!notif.isRead && (!isFault || !isAdmin) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleMarkAsRead(notif._id)}
                        className="text-xs"
                      >
                        Mark read
                      </Button>
                    )}
                  </div>
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
