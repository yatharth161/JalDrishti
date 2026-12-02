import { api } from '../core/api.js';

/**
 * Fetch active city wards for profile and registration dropdowns.
 */
export async function listWards() {
  const response = await api.get('/locations/wards', {
    skipAuthRedirect: true,
    skipErrorToast: true,
  });
  return response.data.data.wards || [];
}
