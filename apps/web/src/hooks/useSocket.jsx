import React, { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getSocket, disconnectSocket } from '../lib/socket';
import { useAuth } from './useAuth';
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
    s.connect();

    const onConnect = () => {
      setConnected(true);
      if (user.societyId) {
        s.emit(SOCKET_EVENTS.JOIN_SOCIETY, { societyId: user.societyId });
      }
    };

    const onDisconnect = () => {
      setConnected(false);
    };

    const onForceLogout = (payload) => {
      queryClient.clear();
      forceClearAuth();
      setConnected(false);
      toast.error(payload?.reason || 'Your session was logged out.');
    };

    const refreshData = () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['machines-list'] });
      queryClient.invalidateQueries({ queryKey: ['machines-all'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings-active'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings-all'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-machines'] });
      queryClient.invalidateQueries({ queryKey: ['admin-machines-selection'] });
      queryClient.invalidateQueries({ queryKey: ['admin-bookings-all'] });
      queryClient.invalidateQueries({ queryKey: ['admin-maintenance'] });
      queryClient.invalidateQueries({ queryKey: ['admin-users-list'] });
      queryClient.invalidateQueries({ queryKey: ['admin-societies-list'] });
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
    ];

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('auth:force_logout', onForceLogout);
    eventsToWatch.forEach((evt) => s.on(evt, refreshData));

    setSocket(s);

    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('auth:force_logout', onForceLogout);
      eventsToWatch.forEach((evt) => s.off(evt, refreshData));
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
