export const API_PREFIX = '/api/v1';

export const ROLES = Object.freeze({
  CITIZEN: 'citizen',
  ADMIN: 'admin',
});

export const ISSUE_CATEGORIES = Object.freeze(['leakage', 'contamination', 'shortage', 'flooding']);

export const ISSUE_SEVERITIES = Object.freeze(['low', 'medium', 'high']);

export const ISSUE_STATUSES = Object.freeze(['pending', 'in_progress', 'resolved']);
