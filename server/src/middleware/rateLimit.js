import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

function shouldSkipRateLimit() {
  return env.isTest && process.env.ENABLE_RATE_LIMIT_IN_TEST !== 'true';
}

function createRateLimitHandler(message) {
  return (_req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message,
      },
    });
  };
}

/**
 * Global API limiter: 300 requests per 15 minutes per IP.
 */
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: shouldSkipRateLimit,
  handler: createRateLimitHandler('Too many requests. Please slow down and try again shortly.'),
});

/**
 * Strict auth limiter: 10 requests per 15 minutes per IP.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: shouldSkipRateLimit,
  handler: createRateLimitHandler(
    'Too many authentication attempts. Please wait 15 minutes before trying again.'
  ),
});
