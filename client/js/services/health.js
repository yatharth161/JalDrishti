import { APP_CONFIG } from '../core/config.js';

export async function getServiceHealth() {
  const response = await fetch(APP_CONFIG.healthEndpoint, {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  });
  if (!response.ok) throw new Error(`Health check failed (${response.status}).`);
  const payload = await response.json();
  if (!payload?.success || !payload.data) {
    throw new Error('Health check returned an unexpected response.');
  }
  return payload.data;
}
