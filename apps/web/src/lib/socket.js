import { io } from 'socket.io-client';
import { getAccessToken } from './api';

let socket = null;

export const initSocket = () => {
  if (socket) return socket;

  const rawWsUrl = import.meta.env.VITE_WS_URL
    ? import.meta.env.VITE_WS_URL.replace(/\/+$/, '')
    : '';
  const url = rawWsUrl || window.location.origin;

  socket = io(url, {
    autoConnect: false,
    auth: (cb) => {
      cb({ token: getAccessToken() });
    },
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 2000,
  });

  return socket;
};

export const getSocket = () => {
  if (!socket) {
    return initSocket();
  }
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
  }
};
