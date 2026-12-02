import { api } from '../core/api.js';

export async function getSummary() {
  const response = await api.get('/analytics/summary', { skipAuthRedirect: true });
  return response.data.data;
}

export async function getBreakdown() {
  const response = await api.get('/analytics/breakdown', { skipAuthRedirect: true });
  return response.data.data;
}

export async function getWards() {
  const response = await api.get('/analytics/wards', { skipAuthRedirect: true });
  return response.data.data.wards || [];
}

export async function getTrends(months = 6) {
  const response = await api.get('/analytics/trends', {
    params: { months },
    skipAuthRedirect: true,
  });
  return response.data.data;
}
