import { env } from '../config/env.js';

export const AUTH_COOKIE_NAME = 'token';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Parse compact duration strings (e.g. "24h", "30m", "7d") into milliseconds.
 * Defaults to 24 hours if format is unrecognized.
 * @param {string} expiresIn
 * @returns {number}
 */
function parseDurationMs(expiresIn) {
  const match = /^(\d+)([smhd])$/i.exec(String(expiresIn || '').trim());
  if (!match) return ONE_DAY_MS;
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * (multipliers[unit] || ONE_DAY_MS);
}

/**
 * Base cookie flags shared between set-cookie and clear-cookie calls.
 */
export function getAuthCookieBaseOptions() {
  return {
    httpOnly: true,
    secure: Boolean(env.isProd || env.cookieSecure),
    sameSite: env.isProd ? 'none' : 'lax',
    path: '/',
  };
}

/**
 * Cookie options used when issuing an authenticated JWT session cookie.
 */
export function getAuthCookieOptions() {
  return {
    ...getAuthCookieBaseOptions(),
    maxAge: parseDurationMs(env.jwtExpiresIn),
  };
}
