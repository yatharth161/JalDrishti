import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);

function extractOrigin(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function getAllowedOrigins(req) {
  const allowed = new Set();

  const configuredOrigin = extractOrigin(env.clientOrigin);
  if (configuredOrigin) {
    allowed.add(configuredOrigin);
  }

  if (env.isDev) {
    allowed.add('http://localhost:5000');
    allowed.add('http://127.0.0.1:5000');
  }

  const host = req.get('host');
  if (host) {
    allowed.add(`${req.protocol}://${host}`);
  }

  return allowed;
}

/**
 * Enforce same-origin checks and JSON-only payloads on state-changing API routes.
 * Complements HttpOnly + SameSite cookies for CSRF defense-in-depth.
 */
export function requireSameOrigin(req, _res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const allowedOrigins = getAllowedOrigins(req);
  const originHeader = req.get('origin');
  const refererHeader = req.get('referer');

  if (originHeader !== undefined) {
    const parsedOrigin = extractOrigin(originHeader);
    if (!parsedOrigin || !allowedOrigins.has(parsedOrigin)) {
      return next(
        new AppError(403, 'FORBIDDEN_ORIGIN', 'Cross-origin state-changing request rejected')
      );
    }
  } else if (refererHeader !== undefined) {
    const parsedRefererOrigin = extractOrigin(refererHeader);
    if (!parsedRefererOrigin || !allowedOrigins.has(parsedRefererOrigin)) {
      return next(
        new AppError(403, 'FORBIDDEN_ORIGIN', 'Cross-origin state-changing request rejected')
      );
    }
  }

  // Enforce JSON-only mutations when a request body is sent (blocks classic HTML form CSRF)
  if (BODY_METHODS.has(req.method)) {
    const contentLength = Number(req.get('content-length') || 0);
    const hasTransferEncoding = Boolean(req.get('transfer-encoding'));
    const hasBody = contentLength > 0 || hasTransferEncoding;
    const contentType = req.get('content-type');

    if ((hasBody || contentType) && !req.is('application/json')) {
      return next(
        new AppError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'State-changing requests must use application/json'
        )
      );
    }
  }

  return next();
}
