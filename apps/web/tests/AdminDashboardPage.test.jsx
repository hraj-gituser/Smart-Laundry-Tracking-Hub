import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockUseAuth = vi.fn();
vi.mock('../src/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../src/services/maintenanceService', () => ({
  analyticsService: {
    getOverview: vi.fn().mockResolvedValue({
      totalMachines: 4,
      availableMachines: 3,
      inUseMachines: 1,
      maintenanceMachines: 0,
      activeMaintenanceTickets: 0,
      activeBookings: 2,
      completedBookings: 10,
      totalUsers: 12,
    }),
    getBookingTrends: vi.fn().mockResolvedValue([{ date: '2027-01-01', total: 3 }]),
    getPeakHours: vi.fn().mockResolvedValue([{ hour: 9, count: 2 }]),
    getFaultyMachines: vi.fn().mockResolvedValue([
      {
        machineId: 'm1',
        machineCode: 'WD-A-001',
        machineName: 'Washer 1',
        hostelName: 'Satish Dhawan Hostel',
        facilityName: 'Main Laundry',
        currentStatus: 'AVAILABLE',
        maintenanceCount: 3,
        lastMaintenanceAt: '2027-01-01T10:00:00.000Z',
      },
    ]),
  },
}));

// Provide ResizeObserver stub for Recharts ResponsiveContainer in JSDOM
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import { AdminDashboardPage } from '../src/pages/admin/AdminDashboardPage';
import { analyticsService } from '../src/services/maintenanceService';

describe('AdminDashboardPage RBAC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows Faulty Machine Alerts and charts for super_admin', async () => {
    mockUseAuth.mockReturnValue({
      user: { _id: 'sa1', role: 'super_admin', firstName: 'Super', lastName: 'Admin' },
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AdminDashboardPage />
        </BrowserRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/faulty machine alerts/i)).toBeInTheDocument();
      expect(screen.getByText(/washer 1/i)).toBeInTheDocument();
      expect(screen.getByText(/daily booking trends/i)).toBeInTheDocument();
      expect(screen.getByText(/peak usage hours/i)).toBeInTheDocument();
    });
    expect(analyticsService.getFaultyMachines).toHaveBeenCalled();
  });

  it('hides Faulty Machine Alerts for hostel admin while keeping trends and peak hours', async () => {
    mockUseAuth.mockReturnValue({
      user: { _id: 'ad1', role: 'admin', societyId: 'soc1', firstName: 'Hostel', lastName: 'Admin' },
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AdminDashboardPage />
        </BrowserRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/daily booking trends/i)).toBeInTheDocument();
      expect(screen.getByText(/peak usage hours/i)).toBeInTheDocument();
    });

    expect(screen.queryByText(/faulty machine alerts/i)).not.toBeInTheDocument();
    expect(analyticsService.getFaultyMachines).not.toHaveBeenCalled();
  });
});
