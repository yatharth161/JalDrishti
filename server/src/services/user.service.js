import bcrypt from 'bcrypt';
import { Location } from '../models/Location.js';
import { User } from '../models/User.js';
import { sanitizeUser } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';

const BCRYPT_COST = 12;

/**
 * Update the authenticated user's allowed profile fields (name, phone, wardId).
 * @param {string} userId
 * @param {{ name?: string, phone?: string, wardId?: string | null }} updates
 */
export async function updateOwnProfile(userId, updates) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User account not found');
  }

  if (updates.wardId !== undefined) {
    if (updates.wardId === null) {
      user.wardId = null;
    } else {
      const wardExists = await Location.exists({ _id: updates.wardId, isActive: true });
      if (!wardExists) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Selected ward is invalid or inactive', [
          { field: 'body.wardId', message: 'Selected ward does not exist or is inactive' },
        ]);
      }
      user.wardId = updates.wardId;
    }
  }

  if (updates.name !== undefined) {
    user.name = updates.name;
  }

  if (updates.phone !== undefined) {
    user.phone = updates.phone === '' ? undefined : updates.phone;
  }

  await user.save();

  const updated = await User.findById(user._id)
    .select('-passwordHash')
    .populate('wardId', 'name code city')
    .lean();

  return sanitizeUser(updated);
}

/**
 * Change the authenticated user's password after verifying the current password.
 * @param {string} userId
 * @param {{ currentPassword: string, newPassword: string }} input
 */
export async function changeOwnPassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User account not found');
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect', [
      { field: 'body.currentPassword', message: 'Current password is incorrect' },
    ]);
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  await user.save();
}
