import { APP_CONFIG } from '../core/config.js';

/**
 * Format an ISO date or timestamp in Asia/Kolkata locale.
 * @param {string | number | Date} value
 * @returns {string}
 */
export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat(APP_CONFIG.locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: APP_CONFIG.timeZone,
  }).format(date);
}

/**
 * Format a numeric value with locale grouping.
 * @param {number} value
 * @returns {string}
 */
export function formatNumber(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return '0';
  return new Intl.NumberFormat(APP_CONFIG.locale).format(value);
}
