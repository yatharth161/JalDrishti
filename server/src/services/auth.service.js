import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Location } from '../models/Location.js';
import { User } from '../models/User.js';
import { sanitizeUser } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { ROLES } from '../utils/constants.js';

const BCRYPT_COST = 12;

function signAuthToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn,
  });
}

async function assertValidActiveWard(wardId) {
  if (!wardId) return;
  const exists = await Location.exists({ _id: wardId, isActive: true });
  if (!exists) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Selected ward is invalid or inactive', [
      { field: 'body.wardId', message: 'Selected ward does not exist or is inactive' },
    ]);
  }
}

/**
 * Register a new citizen user, hash password with bcrypt cost 12, and issue a session JWT.
 * @param {{ name: string, email: string, password: string, phone?: string, wardId?: string }} input
 */
export async function registerCitizen({ name, email, password, phone, wardId }) {
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await User.exists({ email: normalizedEmail });
  if (existing) {
    throw new AppError(409, 'CONFLICT', 'An account with this email already exists', [
      { field: 'body.email', message: 'Email is already registered' },
    ]);
  }

  await assertValidActiveWard(wardId);

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  const created = await User.create({
    name,
    email: normalizedEmail,
    passwordHash,
    role: ROLES.CITIZEN,
    phone: phone || undefined,
    wardId: wardId || null,
    isActive: true,
    lastLoginAt: new Date(),
  });

  const populated = await User.findById(created._id)
    .select('-passwordHash')
    .populate('wardId', 'name code city')
    .lean();

  const token = signAuthToken(created);
  return { user: sanitizeUser(populated), token };
}

/**
 * Authenticate an existing user by email and password, rejecting inactive accounts.
 * Always checks password before account status to avoid leaking account state.
 * @param {{ email: string, password: string }} input
 */
export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail })
    .select('+passwordHash')
    .populate('wardId', 'name code city');

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (!user.isActive) {
    throw new AppError(
      403,
      'ACCOUNT_INACTIVE',
      'Your account has been deactivated. Please contact an administrator.'
    );
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signAuthToken(user);
  return { user: sanitizeUser(user), token };
}
