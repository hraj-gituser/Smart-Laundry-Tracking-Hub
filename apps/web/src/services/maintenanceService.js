import api from '../lib/api';

export const maintenanceService = {
  async getTickets(params = {}) {
    const res = await api.get('/maintenance', { params });
    return res;
  },

  async getTicket(id) {
    const res = await api.get(`/maintenance/${id}`);
    return res.data;
  },

  async createTicket(data) {
    const res = await api.post('/maintenance', data);
    return res.data;
  },

  async updateTicket(id, data) {
    const res = await api.patch(`/maintenance/${id}`, data);
    return res.data;
  },
};

export const notificationService = {
  async getNotifications(params = {}) {
    const res = await api.get('/notifications', { params });
    return res;
  },

  async markAsRead(id) {
    const res = await api.patch(`/notifications/${id}/read`);
    return res.data;
  },

  async markAllAsRead() {
    const res = await api.patch('/notifications/read-all');
    return res.data;
  },

  async resolveComplaint(id) {
    const res = await api.patch(`/notifications/${id}/resolve`);
    return res.data;
  },
};

export const analyticsService = {
  async getOverview(params = {}) {
    const res = await api.get('/analytics/overview', { params });
    return res.data;
  },

  async getMachineUsage(params = {}) {
    const res = await api.get('/analytics/machine-usage', { params });
    return res.data;
  },

  async getBookingTrends(params = {}) {
    const res = await api.get('/analytics/booking-trends', { params });
    return res.data;
  },

  async getPeakHours(params = {}) {
    const res = await api.get('/analytics/peak-hours', { params });
    return res.data;
  },

  async getFaultyMachines(params = {}) {
    const res = await api.get('/analytics/faulty-machines', { params });
    return res.data;
  },
};

export const societyService = {
  async getPublicSocieties() {
    const res = await api.get('/societies/public');
    return res.data;
  },

  async getSocieties(params = {}) {
    const res = await api.get('/societies', { params });
    return res;
  },

  async getSociety(id) {
    const res = await api.get(`/societies/${id}`);
    return res.data;
  },

  async createSociety(data) {
    const res = await api.post('/societies', data);
    return res.data;
  },

  async updateSociety(id, data) {
    const res = await api.patch(`/societies/${id}`, data);
    return res.data;
  },
};
