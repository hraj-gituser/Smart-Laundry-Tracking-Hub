import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { DashboardLayout, AuthLayout, PublicLayout } from '../layouts/Layouts';
import { ProtectedRoute } from '../components/common/ProtectedRoute';

// Public pages
import { LandingPage } from '../pages/public/LandingPage';
import { LoginPage, RegisterPage, NotFoundPage, UnauthorizedPage } from '../pages/public/AuthPages';

// Resident pages
import { ResidentDashboard } from '../pages/resident/DashboardPage';
import { MachinesPage } from '../pages/resident/MachinesPage';
import { BookingPage } from '../pages/resident/BookingPage';
import { MyBookingsPage } from '../pages/resident/MyBookingsPage';
import { NotificationsPage } from '../pages/resident/NotificationsPage';

// Admin pages
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminMachinesPage } from '../pages/admin/AdminMachinesPage';
import { AdminBookingsPage } from '../pages/admin/AdminBookingsPage';
import { AdminMaintenancePage } from '../pages/admin/AdminMaintenancePage';
import { AdminUsersPage, AdminSocietiesPage, AdminAuditPage } from '../pages/admin/AdminExtraPages';

// Operator & Maintenance pages
import { OperatorDashboard } from '../pages/operator/OperatorPages';
import { MaintenanceStaffPage } from '../pages/maintenance/MaintenancePages';

export function AppRoutes() {
  return (
    <Routes>
      {/* Public Routes */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
      </Route>

      {/* Auth Routes */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      {/* Error Routes */}
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* Protected Resident & Common Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<ResidentDashboard />} />
          <Route path="/machines" element={<MachinesPage />} />
          <Route path="/book" element={<BookingPage />} />
          <Route path="/my-bookings" element={<MyBookingsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>
      </Route>

      {/* Protected Admin Routes */}
      <Route element={<ProtectedRoute allowedRoles={['admin', 'super_admin']} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/machines" element={<AdminMachinesPage />} />
          <Route path="/admin/bookings" element={<AdminBookingsPage />} />
          <Route path="/admin/maintenance" element={<AdminMaintenancePage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/analytics" element={<AdminDashboardPage />} />
        </Route>
      </Route>

      {/* Super Admin Only Routes */}
      <Route element={<ProtectedRoute allowedRoles={['super_admin']} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/admin/societies" element={<AdminSocietiesPage />} />
        </Route>
      </Route>

      {/* Protected Operator Routes */}
      <Route element={<ProtectedRoute allowedRoles={['operator', 'admin', 'super_admin']} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/operator" element={<OperatorDashboard />} />
          <Route path="/operator/cycles" element={<OperatorDashboard />} />
          <Route path="/operator/schedule" element={<AdminBookingsPage />} />
        </Route>
      </Route>

      {/* Protected Maintenance Routes */}
      <Route element={<ProtectedRoute allowedRoles={['maintenance', 'admin', 'super_admin']} />}>
        <Route element={<DashboardLayout />}>
          <Route path="/maintenance/tasks" element={<MaintenanceStaffPage />} />
          <Route path="/maintenance/faults" element={<MaintenanceStaffPage />} />
        </Route>
      </Route>

      {/* Catch-all 404 */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
