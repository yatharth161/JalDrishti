import { Issue } from '../models/Issue.js';
import { User } from '../models/User.js';
import { sanitizeUser } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { ROLES } from '../utils/constants.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * List registered users with search, role/status filters, pagination, and issue report counts.
 * @param {{ q?: string, role?: string, isActive?: string, page: number, limit: number }} query
 */
export async function listUsers({ q, role, isActive, page, limit }) {
  const filter = {};

  if (role) {
    filter.role = role;
  }

  if (isActive !== undefined) {
    filter.isActive = isActive === 'true';
  }

  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const skip = (page - 1) * limit;

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('-passwordHash')
      .populate('wardId', 'name code city')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const userIds = users.map((user) => user._id);
  const reportCountMap = new Map();

  if (userIds.length > 0) {
    const counts = await Issue.aggregate([
      {
        $match: {
          reporterId: { $in: userIds },
          isDeleted: false,
        },
      },
      {
        $group: {
          _id: '$reporterId',
          count: { $sum: 1 },
        },
      },
    ]);

    for (const row of counts) {
      reportCountMap.set(row._id.toString(), row.count);
    }
  }

  const sanitizedUsers = users.map((user) =>
    sanitizeUser({
      ...user,
      reportCount: reportCountMap.get(user._id.toString()) || 0,
    })
  );

  return {
    users: sanitizedUsers,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/**
 * Update a target user's role or active status.
 * Blocks an admin from deactivating or demoting their own account.
 * @param {string} targetUserId
 * @param {string} actorUserId
 * @param {{ role?: string, isActive?: boolean }} updates
 */
export async function updateUserByAdmin(targetUserId, actorUserId, updates) {
  if (targetUserId === actorUserId) {
    if (updates.isActive === false) {
      throw new AppError(
        400,
        'SELF_DEACTIVATION_FORBIDDEN',
        'You cannot deactivate your own account'
      );
    }
    if (updates.role !== undefined && updates.role !== ROLES.ADMIN) {
      throw new AppError(400, 'SELF_DEMOTION_FORBIDDEN', 'You cannot demote your own admin role');
    }
  }

  const user = await User.findById(targetUserId);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  if (updates.role !== undefined) {
    user.role = updates.role;
  }

  if (updates.isActive !== undefined) {
    user.isActive = updates.isActive;
  }

  await user.save();

  const [populated, reportCount] = await Promise.all([
    User.findById(user._id).select('-passwordHash').populate('wardId', 'name code city').lean(),
    Issue.countDocuments({ reporterId: user._id, isDeleted: false }),
  ]);

  return sanitizeUser({ ...populated, reportCount });
}
