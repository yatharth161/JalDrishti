import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AUTH_COOKIE_NAME, getAuthCookieBaseOptions } from '../utils/cookies.js';

/**
 * Normalize a user document (lean or hydrated) into a safe public/session shape.
 * Never includes passwordHash.
 * @param {Record<string, any>} userDoc
 */
export function sanitizeUser(userDoc) {
  if (!userDoc) return null;

  const wardPopulated =
    userDoc.wardId && typeof userDoc.wardId === 'object' && userDoc.wardId.name
      ? {
          id: userDoc.wardId._id.toString(),
          name: userDoc.wardId.name,
          code: userDoc.wardId.code,
          city: userDoc.wardId.city,
        }
      : userDoc.ward || null;

  const wardId =
    userDoc.wardId && typeof userDoc.wardId === 'object' && userDoc.wardId._id
      ? userDoc.wardId._id.toString()
      : userDoc.wardId
        ? userDoc.wardId.toString()
        : null;

  const safe = {
    id: userDoc._id.toString(),
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    phone: userDoc.phone || '',
    wardId,
    ward: wardPopulated,
    isActive: Boolean(userDoc.isActive),
    lastLoginAt: userDoc.lastLoginAt || null,
    createdAt: userDoc.createdAt || null,
    updatedAt: userDoc.updatedAt || null,
  };

  if (typeof userDoc.reportCount === 'number') {
    safe.reportCount = userDoc.reportCount;
  }

  return safe;
}

/**
 * Verify JWT stored in the HttpOnly cookie and load the latest user state from MongoDB.
 * Rejects missing/invalid/expired tokens and deactivated accounts.
 */
export const requireAuth = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired authentication session');
  }

  if (!payload?.sub || typeof payload.sub !== 'string') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid authentication token payload');
  }

  const user = await User.findById(payload.sub)
    .select('-passwordHash')
    .populate('wardId', 'name code city')
    .lean();

  if (!user) {
    res.clearCookie(AUTH_COOKIE_NAME, getAuthCookieBaseOptions());
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentication session is no longer valid');
  }

  if (!user.isActive) {
    res.clearCookie(AUTH_COOKIE_NAME, getAuthCookieBaseOptions());
    throw new AppError(
      403,
      'ACCOUNT_INACTIVE',
      'Your account has been deactivated. Please contact an administrator.'
    );
  }

  req.user = sanitizeUser(user);
  next();
});
