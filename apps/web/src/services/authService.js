import api, { setAccessToken, refreshAccessToken } from '../lib/api';
import { disconnectSocket } from '../lib/socket';

export const authService = {
  async register(data) {
    const res = await api.post('/auth/register', data);
    if (res.data?.accessToken) {
      setAccessToken(res.data.accessToken);
    }
    return res.data;
  },

  async login(credentials) {
    const res = await api.post('/auth/login', credentials);
    if (res.data?.accessToken) {
      setAccessToken(res.data.accessToken);
    }
    return res.data;
  },

  async logout() {
    try {
      await api.post('/auth/logout');
    } finally {
      setAccessToken(null);
      disconnectSocket();
    }
  },

  async logoutAll() {
    try {
      await api.post('/auth/logout-all');
    } finally {
      setAccessToken(null);
      disconnectSocket();
    }
  },

  async getMe() {
    const res = await api.get('/auth/me');
    return res.data?.user || res.data;
  },

  async refreshToken() {
    return refreshAccessToken();
  },
};
