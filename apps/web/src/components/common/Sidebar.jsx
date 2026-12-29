import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { cn } from '../../lib/utils';
import {
  WashingMachine,
  LayoutDashboard,
  CalendarCheck,
  CalendarDays,
  History,
  Wrench,
  Building,
  Bell,
  Sliders,
} from 'lucide-react';

export function Sidebar({ isOpen, onClose }) {
  const { user } = useAuth();
  const role = user?.role;

  const residentNav = [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Machines', to: '/machines', icon: WashingMachine },
    { label: 'Book Machine', to: '/book', icon: CalendarDays },
    { label: 'My Bookings', to: '/my-bookings', icon: CalendarCheck },
    { label: 'Notifications', to: '/notifications', icon: Bell },
  ];

  const adminNav = [
    { label: 'Admin Overview', to: '/admin', icon: LayoutDashboard },
    { label: 'Machine Management', to: '/admin/machines', icon: WashingMachine },
    { label: 'All Bookings', to: '/admin/bookings', icon: CalendarCheck },
    { label: 'Maintenance Hub', to: '/admin/maintenance', icon: Wrench },
    ...(role === 'super_admin' ? [{ label: 'Hostels', to: '/admin/societies', icon: Building }] : []),
  ];

  const operatorNav = [
    { label: 'Operator Board', to: '/operator', icon: LayoutDashboard },
    { label: 'Cycle Control', to: '/operator/cycles', icon: Sliders },
    { label: 'Day Schedule', to: '/operator/schedule', icon: CalendarDays },
  ];

  const maintenanceNav = [
    { label: 'Tasks Board', to: '/maintenance/tasks', icon: Wrench },
    { label: 'Fault Reports', to: '/maintenance/faults', icon: Sliders },
  ];

  let navItems = residentNav;
  if (role === 'admin' || role === 'super_admin') {
    navItems = adminNav;
  } else if (role === 'operator') {
    navItems = operatorNav;
  } else if (role === 'maintenance') {
    navItems = maintenanceNav;
  }

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={cn(
          'fixed top-0 bottom-0 left-0 w-64 bg-slate-900 text-slate-300 z-50 flex flex-col transition-transform duration-200 ease-in-out lg:translate-x-0 lg:static',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="h-16 flex items-center gap-3 px-6 border-b border-slate-800 text-white font-bold text-lg">
          <div className="p-2 bg-primary-600 rounded-lg text-white">
            <WashingMachine className="w-5 h-5" />
          </div>
          <span>SmartLaundry</span>
        </div>

        <div className="flex-1 py-6 px-4 space-y-1.5 overflow-y-auto custom-scrollbar">
          <div className="px-3 pb-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Navigation
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary-600 text-white shadow-sm'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  )
                }
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>

        <div className="p-4 border-t border-slate-800">
          <div className="bg-slate-800/60 rounded-lg p-3 text-xs text-slate-400">
            <p className="font-semibold text-slate-300">Smart Laundry Hub</p>
            <p className="mt-0.5">Cycle: 40 Mins (Wash + Dry)</p>
          </div>
        </div>
      </aside>
    </>
  );
}
