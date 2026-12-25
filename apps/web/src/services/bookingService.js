import api from '../lib/api';

export const bookingService = {
  async createHold(data) {
    const res = await api.post('/bookings/holds', data);
    return res.data;
  },

  async confirmBooking(bookingId) {
    const res = await api.post(`/bookings/${bookingId}/confirm`);
    return res.data;
  },

  async cancelBooking(bookingId, reason = '') {
    const res = await api.post(`/bookings/${bookingId}/cancel`, { reason });
    return res.data;
  },

  async completeBooking(bookingId) {
    const res = await api.post(`/bookings/${bookingId}/complete`);
    return res.data;
  },

  async getMyBookings(params = {}) {
    const res = await api.get('/bookings/my', { params });
    return res;
  },

  async getBooking(id) {
    const res = await api.get(`/bookings/${id}`);
    return res.data;
  },
   
  async listBookings(params = {}) {
    const res = await api.get('/bookings', { params });
    return res;
  },

  async getAvailability(machineId, date) {
    const res = await api.get(`/bookings/availability/${machineId}`, { params: { date } });
    return res.data;
  },
};
