import api from '../lib/api';

export const machineService = {
  async getMachines(params = {}) {
    const res = await api.get('/machines', { params });
    return res;
  },

  async getMachine(id) {
    const res = await api.get(`/machines/${id}`);
    return res.data;
  },

  async getMachineDetails(id) {
    const res = await api.get(`/machines/${id}/details`);
    return res.data;
  },

  async createMachine(data) {
    const res = await api.post('/machines', data);
    return res.data;
  },

  async updateMachine(id, data) {
    const res = await api.patch(`/machines/${id}`, data);
    return res.data;
  },

  async updateStatus(id, status, reason = '') {
    const res = await api.patch(`/machines/${id}/status`, { status, reason });
    return res.data;
  },

  async getMachineHistory(id, params = {}) {
    const res = await api.get(`/machines/${id}/history`, { params });
    return res.data;
  },

  async getAvailability(id, date) {
    const res = await api.get(`/machines/${id}/availability`, { params: { date } });
    return res.data;
  },

  async reportFault(id, faultData) {
    const res = await api.post(`/machines/${id}/fault-reports`, faultData);
    return res.data;
  },
};
