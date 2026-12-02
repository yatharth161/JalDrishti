import { getAllowedOrigins } from './origin.js';
import { AppError } from '../utils/AppError.js';

/**
 * Allow the configured frontend origin and the local development frontend.
 */
export function corsForFrontend(req, res, next) {
  const origin = req.get('origin');
  const allowedOrigins = getAllowedOrigins(req);
  const isAllowedOrigin = Boolean(origin && allowedOrigins.has(origin));

  if (isAllowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }

  if (req.method === 'OPTIONS') {
    if (!isAllowedOrigin) {
      return next(new AppError(403, 'FORBIDDEN_ORIGIN', 'Cross-origin request rejected'));
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type');
    return res.sendStatus(204);
  }

  return next();
}
