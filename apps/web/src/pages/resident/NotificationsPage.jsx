import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { notificationService } from '../../services/maintenanceService';
import { Card, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Spinner, EmptyState } from '../../components/ui/Feedback';
import { formatDate } from '../../lib/utils';
import { Bell, CheckCheck, Clock } from 'lucide-react';
import toast from 'react-hot-toast';

export function NotificationsPage() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['notifications-list'],
    queryFn: () => notificationService.getNotifications({ limit: 20 }),
  });

  const notifications = data?.data || [];

  const handleMarkAsRead = async (id) => {
    try {
      await notificationService.markAsRead(id);
      refetch();
    } catch (err) {
      toast.error('Could not mark read');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      toast.success('All marked as read');
      refetch();
    } catch (err) {
      toast.error('Failed to mark all as read');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Notifications</h1>
          <p className="text-sm text-slate-500 mt-1">
            Machine cycle alerts, booking reminders, and announcements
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
          description="You will receive alerts here when your washing cycles finish or slots expire."
        />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((notif) => (
            <Card
              key={notif._id}
              className={`transition-colors ${notif.isRead ? 'bg-white opacity-80' : 'bg-primary-50/20 border-primary-200'}`}
            >
              <CardBody className="p-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className={`p-2 rounded-xl mt-0.5 ${notif.isRead ? 'bg-slate-100 text-slate-500' : 'bg-primary-100 text-primary-700'}`}>
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-800">{notif.title}</h4>
                    <p className="text-xs text-slate-600 mt-0.5">{notif.message}</p>
                    <span className="text-[11px] text-slate-400 mt-2 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatDate(notif.createdAt, 'MMM dd, hh:mm a')}
                    </span>
                  </div>
                </div>

                {!notif.isRead && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleMarkAsRead(notif._id)}
                    className="text-xs"
                  >
                    Mark read
                  </Button>
                )}
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
