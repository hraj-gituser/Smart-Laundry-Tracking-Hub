import React, { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { StatusIndicator } from '../ui/Controls';
import { Bell, LogOut, User, Menu, WashingMachine } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function Header({ onMenuToggle }) {
  const { user, logout } = useAuth();
  const isOnline = useOnlineStatus();
  const navigate = useNavigate();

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
          className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg relative"
        >
          <Bell className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 pl-2 border-l border-slate-200">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-semibold text-slate-800 leading-none">
              {user?.firstName} {user?.lastName}
            </p>
            <p className="text-xs text-slate-500 uppercase tracking-wider mt-1">
              {user?.role?.replace('_', ' ')}
            </p>
          </div>

          <button
            onClick={logout}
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
