import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  mockToastError,
  mockToastSuccess,
  mockCreateHold,
  mockQueueOfflineAction,
  futureStart,
  futureEnd,
} = vi.hoisted(() => ({
  mockToastError: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockCreateHold: vi.fn(),
  mockQueueOfflineAction: vi.fn(),
  futureStart: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
  futureEnd: new Date(Date.now() + 160 * 60 * 1000).toISOString(),
}));

vi.mock('react-hot-toast', () => {
  const toastFn = vi.fn();
  toastFn.error = mockToastError;
  toastFn.success = mockToastSuccess;
  toastFn.loading = vi.fn();
  return { default: toastFn };
});

vi.mock('../src/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { _id: 'u1', id: 'u1', role: 'resident', societyId: 's1' },
  }),
}));

vi.mock('../src/hooks/useOnlineStatus', () => ({
  useOnlineStatus: () => true,
}));

vi.mock('../src/services/machineService', () => ({
  machineService: {
    getMachines: vi.fn().mockResolvedValue({
      data: [
        {
          _id: 'm1',
          machineId: 'WD-01',
          machineName: 'Washer 1',
          facilityName: 'Main Laundry',
          capacity: 8,
          status: 'AVAILABLE',
        },
      ],
    }),
  },
}));

vi.mock('../src/services/bookingService', () => ({
  bookingService: {
    getMyActiveHold: vi.fn().mockResolvedValue(null),
    getAvailability: vi.fn().mockResolvedValue([
      { index: 10, start: futureStart, end: futureEnd, label: '09:20 - 10:00', status: 'available' },
    ]),
    createHold: mockCreateHold,
  },
}));

vi.mock('../src/lib/db', () => ({
  db: null,
  queueOfflineAction: mockQueueOfflineAction,
  saveActiveHold: vi.fn().mockResolvedValue(undefined),
  getActiveHold: vi.fn().mockResolvedValue(null),
  clearActiveHold: vi.fn().mockResolvedValue(undefined),
  removeOfflineActionsForHold: vi.fn().mockResolvedValue(undefined),
  getPendingOfflineActions: vi.fn().mockResolvedValue([]),
  cacheMachines: vi.fn().mockResolvedValue(undefined),
  getCachedMachines: vi.fn().mockResolvedValue([]),
  registerBackgroundSync: vi.fn().mockResolvedValue(false),
  setApiBaseMeta: vi.fn().mockResolvedValue(undefined),
}));

import { isOfflineNetworkError } from '../src/lib/api';
import { BookingPage } from '../src/pages/resident/BookingPage';

describe('Booking Error Toast & Offline Classification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('distinguishes HTTP 4xx server rejections from true offline network errors', () => {
    const server400 = Object.assign(new Error('You already have 3 active bookings. Maximum allowed: 3'), {
      response: { status: 400 },
      status: 400,
      isNetworkError: false,
    });
    const offlineErr = Object.assign(new Error('Network Error'), {
      response: undefined,
      code: 'ERR_NETWORK',
      isNetworkError: true,
    });

    expect(isOfflineNetworkError(server400)).toBe(false);
    expect(isOfflineNetworkError(offlineErr)).toBe(true);
  });

  it('shows exact server error toasts instead of queuing offline when hitting max 3 bookings or >7 days limit', async () => {
    const maxBookingsErr = Object.assign(
      new Error('You already have 3 active bookings. Maximum allowed: 3'),
      { response: { status: 400 }, status: 400, isNetworkError: false }
    );
    mockCreateHold.mockRejectedValueOnce(maxBookingsErr);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <BookingPage />
        </BrowserRouter>
      </QueryClientProvider>
    );

    const slotBtn = await screen.findByRole('button', { name: /\d{2}:\d{2}\s*-\s*\d{2}:\d{2}/i });
    fireEvent.click(slotBtn);

    const holdBtn = await screen.findByRole('button', { name: /hold slot/i });
    await waitFor(() => expect(holdBtn).not.toBeDisabled());
    fireEvent.click(holdBtn);

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        'You already have 3 active bookings. Maximum allowed: 3'
      );
    });
    expect(mockQueueOfflineAction).not.toHaveBeenCalled();
    expect(mockToastSuccess).not.toHaveBeenCalled();

    // Now test 7-day advance rejection from server (e.g. mobile native date picker bypass)
    const advanceErr = Object.assign(
      new Error('Cannot book more than 7 days in advance'),
      { response: { status: 400 }, status: 400, isNetworkError: false }
    );
    mockCreateHold.mockRejectedValueOnce(advanceErr);
    fireEvent.click(holdBtn);

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith('Cannot book more than 7 days in advance');
    });
    expect(mockQueueOfflineAction).not.toHaveBeenCalled();
  });
});
