import { api } from '../core/api.js';

/**
 * List registered users (admin only) with optional search, role, status, and pagination.
 * @param {{ q?: string, role?: string, isActive?: string, page?: number, limit?: number }} [params]
 */
export async function listUsers(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== '' && value !== undefined && value !== null
    )
  );
  const response = await api.get('/admin/users', { params: cleanParams });
  return {
    users: response.data.data.users || [],
    meta: response.data.meta || { page: 1, limit: 20, total: 0, totalPages: 1 },
  };
}

export async function getDashboardOverview() {
  const response = await api.get('/admin/dashboard/overview');
  return response.data.data;
}

/**
 * List admin complaint records with supported search, filters, and pagination.
 */
export async function listIssues(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== '' && value !== undefined && value !== null
    )
  );
  const response = await api.get('/admin/issues', { params: cleanParams });
  return {
    issues: response.data.data.issues || [],
    meta: response.data.meta || { page: 1, limit: 20, total: 0, totalPages: 1 },
  };
}

export async function getIssue(issueId) {
  const response = await api.get(`/admin/issues/${encodeURIComponent(issueId)}`);
  return response.data.data;
}

export async function updateIssueStatus(issueId, payload) {
  const response = await api.patch(`/admin/issues/${encodeURIComponent(issueId)}/status`, payload);
  return response.data.data.issue;
}

export async function listMapIssues(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== '' && value !== undefined && value !== null
    )
  );
  const response = await api.get('/admin/issues/map', { params: cleanParams });
  return { issues: response.data.data.issues || [], meta: response.data.meta };
}

export async function findNearbyIssues({ lat, lng, radius }) {
  const response = await api.get('/admin/issues/nearby', { params: { lat, lng, radius } });
  return { issues: response.data.data.issues || [], meta: response.data.meta };
}

/**
 * Update a user's role or active status (admin only).
 * @param {string} userId
 * @param {{ role?: 'citizen' | 'admin', isActive?: boolean }} payload
 */
export async function updateUser(userId, payload) {
  const response = await api.patch(`/admin/users/${encodeURIComponent(userId)}`, payload);
  return response.data.data.user;
}
