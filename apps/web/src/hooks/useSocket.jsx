import React, { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getSocket, disconnectSocket } from '../lib/socket';
import { getAccessToken } from '../lib/api';
import { useAuth } from './useAuth';
import { authService } from '../services/authService';
import { SOCKET_EVENTS } from '../lib/constants';
import toast from 'react-hot-toast';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user, forceClearAuth } = useAuth();
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!user) {
      disconnectSocket();
      setConnected(false);
      return;
    }

    const s = getSocket();
    let handledForceLogout = false;

    const triggerInstantLogout = (reason) => {
      if (handledForceLogout) return;
      handledForceLogout = true;
      queryClient.clear();
      forceClearAuth();
      setConnected(false);
      toast.error(reason || 'Your session was logged out.');
    };

    const onConnect = () => {
      setConnected(true);
      if (user.societyId) {
        s.emit(SOCKET_EVENTS.JOIN_SOCIETY, { societyId: user.societyId });
      }
      // If connectionStateRecovery could not replay missed events (>2m offline), hydrate fresh state
      if (!s.recovered) {
        refreshData();
      }
    };

    const onForceLogout = (payload) => {
      triggerInstantLogout(payload?.reason || 'Your session was logged out.');
    };

    const onDisconnect = async (reason) => {
      setConnected(false);
      // Fallback: if server forcefully closed the socket, verify if session was revoked
      if (reason === 'io server disconnect' && !handledForceLogout) {
        try {
          await authService.refreshToken();
          if (!handledForceLogout) {
            s.connect();
          }
        } catch (_err) {
          triggerInstantLogout('Your session was logged out.');
        }
      }
    };

    const onConnectError = async (err) => {
      setConnected(false);
      const msg = (err?.message || '').toLowerCase();
      if (msg.includes('revoked') || msg.includes('logged out') || msg.includes('disabled')) {
        triggerInstantLogout(err.message);
      } else if (msg.includes('expired') || msg.includes('invalid')) {
        try {
          await authService.refreshToken();
          if (!handledForceLogout) {
            s.connect();
          }
        } catch (_refreshErr) {
          triggerInstantLogout('Session expired. Please sign in again.');
        }
      }
    };

    const onTokenRefreshed = (evt) => {
      const nextToken = evt?.detail?.token || getAccessToken();
      if (!nextToken) return;
      if (s.connected) {
        s.emit('auth:refresh', { token: nextToken });
      } else {
        s.connect();
      }
    };

    const onFaultAlert = (payload) => {
      if (user?.role === 'super_admin') {
        queryClient.invalidateQueries({ queryKey: ['admin-faulty-machines'] });
        const count = payload?.faultyMachines?.length || 1;
        toast.error(`Alert: ${count} machine(s) exceeded 2 maintenance schedules in 7 days!`);
      }
    };

    if (getAccessToken()) {
      s.connect();
    }

    const refreshData = () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machines-list'] });
      queryClient.invalidateQueries({ queryKey: ['machines-all'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings-active'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings-all'] });
      queryClient.invalidateQueries({ queryKey: ['my-active-hold'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-machines'] });
      queryClient.invalidateQueries({ queryKey: ['admin-machines-selection'] });
      queryClient.invalidateQueries({ queryKey: ['admin-bookings-all'] });
      queryClient.invalidateQueries({ queryKey: ['admin-maintenance'] });
      queryClient.invalidateQueries({ queryKey: ['admin-faulty-machines'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-trends'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-peak-hours'] });
      queryClient.invalidateQueries({ queryKey: ['admin-users-list'] });
      queryClient.invalidateQueries({ queryKey: ['admin-societies-list'] });
      queryClient.invalidateQueries({ queryKey: ['admin-societies-select'] });
      queryClient.invalidateQueries({ queryKey: ['public-societies'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-list'] });
      queryClient.invalidateQueries({ queryKey: ['operator-machines'] });
      queryClient.invalidateQueries({ queryKey: ['operator-active-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['staff-maintenance-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['machine-slots'] });
    };

    const eventsToWatch = [
      SOCKET_EVENTS.MACHINE_STATUS_CHANGED,
      SOCKET_EVENTS.BOOKING_CREATED,
      SOCKET_EVENTS.BOOKING_CONFIRMED,
      SOCKET_EVENTS.BOOKING_CANCELLED,
      SOCKET_EVENTS.BOOKING_HOLD_EXPIRED,
      SOCKET_EVENTS.BOOKING_STARTED,
      SOCKET_EVENTS.BOOKING_COMPLETED,
      'maintenance:created',
      'maintenance:updated',
      SOCKET_EVENTS.NOTIFICATION_NEW,
      SOCKET_EVENTS.NOTIFICATION_READ,
      'notification:updated',
      'society:created',
    ];

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('connect_error', onConnectError);
    s.on('auth:force_logout', onForceLogout);
    s.on(SOCKET_EVENTS.MACHINE_FAULT_ALERT, onFaultAlert);
    eventsToWatch.forEach((evt) => s.on(evt, refreshData));
    window.addEventListener('auth:token-refreshed', onTokenRefreshed);

    setSocket(s);

    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('connect_error', onConnectError);
      s.off('auth:force_logout', onForceLogout);
      s.off(SOCKET_EVENTS.MACHINE_FAULT_ALERT, onFaultAlert);
      eventsToWatch.forEach((evt) => s.off(evt, refreshData));
      window.removeEventListener('auth:token-refreshed', onTokenRefreshed);
      s.disconnect();
    };
  }, [user, queryClient, forceClearAuth]);

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}
