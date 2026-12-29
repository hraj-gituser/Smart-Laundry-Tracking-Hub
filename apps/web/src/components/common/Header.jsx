import React, { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationService } from '../../services/maintenanceService';
import { StatusIndicator } from '../ui/Controls';
import { Bell, LogOut, ShieldOff, Menu, WashingMachine } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

export function Header({ onMenuToggle }) {
  const { user, logout, logoutAll } = useAuth();
  const isOnline = useOnlineStatus();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const { data: unreadData } = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: () => notificationService.getNotifications({ unread: true, limit: 1 }),
    enabled: Boolean(user),
    refetchInterval: 15000,
  });
  const unreadCount = unreadData?.meta?.unreadCount ?? 0;

  const handleLogout = async () => {
    try {
      await logout();
      queryClient.clear();
      navigate('/login');
    } catch (_err) {
      queryClient.clear();
      navigate('/login');
    }
  };

  const handleLogoutAll = async () => {
    setLoggingOutAll(true);
    try {
      await logoutAll();
      queryClient.clear();
      toast.success('Logged out from all devices');
      navigate('/login');
    } catch (_err) {
      toast.error('Failed to revoke all sessions');
    } finally {
      setLoggingOutAll(false);
    }
  };

  return (
    <header className="h-16 bg-white border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuToggle}
          className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg lg:hidden"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 lg:hidden font-bold text-primary-600">
          <WashingMachine className="w-6 h-6" />
          <span>LaundryHub</span>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <StatusIndicator isOnline={isOnline} />

        <button
          onClick={() => navigate('/notifications')}
          aria-label="Notifications"
          className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg relative"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span
              data-testid="unread-notifications-dot"
              className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-white"
            />
          )}
        </button>

        <div className="flex items-center gap-2 sm:gap-3 pl-2 border-l border-slate-200">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-semibold text-slate-800 leading-none">
              {user?.firstName} {user?.lastName}
            </p>
            <p className="text-xs text-slate-500 uppercase tracking-wider mt-1">
              {user?.role?.replace('_', ' ')}
            </p>
          </div>

          <button
            onClick={handleLogoutAll}
            disabled={loggingOutAll}
            title="Log out from all devices"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors disabled:opacity-50"
          >
            <ShieldOff className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Logout All</span>
          </button>

          <button
            onClick={handleLogout}
            title="Log out"
            className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>
  );
}
