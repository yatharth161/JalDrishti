import { api } from '../core/api.js';

/**
 * Register a new citizen account. Server sets the HttpOnly JWT cookie.
 * @param {{ name: string, email: string, password: string, phone?: string, wardId?: string }} payload
 */
export async function register(payload) {
  const response = await api.post('/auth/register', payload, {
    skipAuthRedirect: true,
    skipErrorToast: true,
  });
  return response.data.data.user;
}

/**
 * Authenticate an existing user. Server sets the HttpOnly JWT cookie.
 * @param {{ email: string, password: string }} payload
 */
export async function login(payload) {
  const response = await api.post('/auth/login', payload, {
    skipAuthRedirect: true,
    skipErrorToast: true,
  });
  return response.data.data.user;
}

/**
 * Clear the server HttpOnly JWT session cookie.
 */
export async function logout() {
  const response = await api.post(
    '/auth/logout',
    {},
    {
      skipAuthRedirect: true,
      skipErrorToast: true,
    }
  );
  return response.data.data;
}

/**
 * Fetch the currently authenticated user's profile from the server.
 */
export async function getMe() {
  const response = await api.get('/auth/me', {
    skipAuthRedirect: true,
    skipErrorToast: true,
  });
  return response.data.data.user;
}

/**
 * Update the authenticated user's own profile (name, phone, wardId).
 * @param {{ name?: string, phone?: string, wardId?: string | null }} payload
 */
export async function updateProfile(payload) {
  const response = await api.patch('/users/me', payload);
  return response.data.data.user;
}

/**
 * Change the authenticated user's password after verifying currentPassword.
 * @param {{ currentPassword: string, newPassword: string }} payload
 */
export async function changePassword(payload) {
  const response = await api.patch('/users/me/password', payload, {
    skipAuthRedirect: true,
  });
  return response.data.data;
}
