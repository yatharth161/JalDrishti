import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

/**
 * 404 handler for unmatched API routes.
 */
export function notFoundApiHandler(req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * Normalize known framework/database errors (Zod, Mongoose, malformed JSON) into AppError.
 * @param {Error} err
 * @returns {AppError}
 */
function normalizeError(err) {
  if (err instanceof AppError) {
    return err;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    return new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', details);
  }

  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return new AppError(400, 'INVALID_JSON', 'Malformed JSON request body');
  }

  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    const field = fields[0] || 'resource';
    return new AppError(409, 'CONFLICT', `Duplicate value for ${field}`, [
      { field, message: `${field} already exists` },
    ]);
  }

  if (err?.name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map((item) => ({
      field: item.path || 'field',
      message: item.message,
    }));
    return new AppError(400, 'VALIDATION_ERROR', 'Database validation failed', details);
  }

  if (err?.name === 'CastError') {
    return new AppError(400, 'INVALID_ID', `Invalid value for ${err.path || 'identifier'}`);
  }

  return new AppError(
    err?.status || 500,
    err?.code || 'INTERNAL_ERROR',
    err?.message || 'An unexpected internal error occurred.'
  );
}

/**
 * Central Express error middleware enforcing the standard API error envelope.
 */
export function errorHandler(err, _req, res, _next) {
  const appError = normalizeError(err);
  const status = appError.status || 500;
  const message =
    status >= 500 && env.isProd ? 'An unexpected internal error occurred.' : appError.message;

  if (status >= 500 && !env.isTest) {
    if (env.isProd) {
      console.error('[server:error]', {
        status,
        error: err?.name || 'Error',
      });
    } else {
      console.error('[server:error]', err);
    }
  }

  const errorPayload = {
    code: appError.code,
    message,
  };

  if (appError.details && !(status >= 500 && env.isProd)) {
    errorPayload.details = appError.details;
  }

  res.status(status).json({
    success: false,
    error: errorPayload,
  });
}
