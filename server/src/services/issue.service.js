import mongoose from 'mongoose';
import { Issue } from '../models/Issue.js';
import { StatusHistory } from '../models/StatusHistory.js';
import { Location } from '../models/Location.js';
import { AppError } from '../utils/AppError.js';
import { generateTicketId } from '../utils/ticketId.js';
import { env } from '../config/env.js';
import { verifyCloudinaryImage } from './cloudinary.service.js';
import { invalidateAnalyticsCache } from '../utils/analyticsCache.js';
import { ISSUE_STATUSES } from '../utils/constants.js';

const { isValidObjectId } = mongoose;
const allowedStatusTransitions = Object.freeze({
  pending: Object.freeze(['in_progress']),
  in_progress: Object.freeze(['resolved']),
  resolved: Object.freeze([]),
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Sanitize an issue document for public API responses (no reporter PII). */
function sanitizeIssue(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject({ virtuals: false }) : { ...doc };

  return {
    id: obj._id.toString(),
    ticketId: obj.ticketId,
    title: obj.title,
    category: obj.category,
    severity: obj.severity,
    status: obj.status,
    description: obj.description,
    images: (obj.images || []).map((img) => ({
      url: img.url,
      publicId: img.publicId,
      width: img.width,
      height: img.height,
    })),
    location: {
      type: 'Point',
      coordinates: obj.location?.coordinates ?? [],
    },
    address: obj.address || '',
    wardId: obj.wardId ? obj.wardId.toString() : null,
    wardName: obj.wardName || 'Unassigned',
    upvoteCount: obj.upvoteCount || 0,
    resolutionNote: obj.resolutionNote || '',
    resolvedAt: obj.resolvedAt || null,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

function sanitizeAdminIssue(doc) {
  const reporter = doc.reporterId;
  const issue = sanitizeIssue(doc);

  return {
    ...issue,
    reporter: reporter?._id
      ? {
          id: reporter._id.toString(),
          name: reporter.name,
          email: reporter.email,
          phone: reporter.phone || '',
        }
      : null,
  };
}

function sanitizeAdminHistory(entry) {
  const actor = entry.changedBy;
  return {
    id: entry._id.toString(),
    fromStatus: entry.fromStatus,
    toStatus: entry.toStatus,
    changedBy: actor?._id
      ? {
          id: actor._id.toString(),
          name: actor.name,
          email: actor.email,
          role: actor.role,
        }
      : actor
        ? { id: actor.toString() }
        : null,
    note: entry.note || '',
    createdAt: entry.createdAt,
  };
}

function assertStatusTransition(fromStatus, toStatus) {
  if (!ISSUE_STATUSES.includes(toStatus)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid issue status');
  }
  if (!allowedStatusTransitions[fromStatus]?.includes(toStatus)) {
    throw new AppError(
      422,
      'INVALID_STATUS_TRANSITION',
      `Issue status cannot transition from ${fromStatus} to ${toStatus}`
    );
  }
}

function isTransactionUnsupported(error) {
  return (
    error?.code === 20 ||
    error?.codeName === 'IllegalOperation' ||
    /transaction numbers are only allowed on a replica set member or mongos/i.test(
      error?.message || ''
    )
  );
}

/** Validate ward ObjectId and confirm it's active. Returns { wardId, wardName }. */
async function resolveWard(wardId) {
  if (!wardId) return { wardId: null, wardName: 'Unassigned' };
  if (!isValidObjectId(wardId)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid ward ID', [
      { field: 'body.wardId', message: 'Ward ID is not a valid ObjectId' },
    ]);
  }
  const ward = await Location.findOne({ _id: wardId, isActive: true }).select('name').lean();
  if (!ward) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Selected ward is invalid or inactive', [
      { field: 'body.wardId', message: 'Ward does not exist or is inactive' },
    ]);
  }
  return { wardId: ward._id, wardName: ward.name };
}

/**
 * Create a new issue report.
 */
export async function createIssue(
  { title, category, severity, description, lat, lng, address, images, wardId: rawWardId },
  reporterId
) {
  const verifiedImages = await Promise.all(
    (images || []).map((image) => verifyCloudinaryImage(image, env.cloudinary))
  );
  const { wardId, wardName } = await resolveWard(rawWardId);

  let ticketId;
  let attempts = 0;
  do {
    ticketId = generateTicketId();
    attempts += 1;
    if (attempts > 5)
      throw new AppError(500, 'SERVER_ERROR', 'Could not generate unique ticket ID');
  } while (await Issue.exists({ ticketId }));

  const issue = await Issue.create({
    ticketId,
    title,
    category,
    severity,
    status: 'pending',
    description,
    images: verifiedImages,
    location: { type: 'Point', coordinates: [lng, lat] },
    address: address || '',
    wardId: wardId || null,
    wardName,
    reporterId,
  });

  invalidateAnalyticsCache();
  await StatusHistory.create({
    issueId: issue._id,
    fromStatus: null,
    toStatus: 'pending',
    changedBy: reporterId,
    note: 'Issue created',
  });

  return sanitizeIssue(issue);
}

/**
 * List public issues with filtering and pagination.
 */
export async function listPublicIssues({
  status,
  severity,
  category,
  ward,
  q,
  sort = 'newest',
  page = 1,
  limit = 20,
}) {
  const filter = { isDeleted: false };
  if (status) filter.status = status;
  if (severity) filter.severity = severity;
  if (category) filter.category = category;
  if (ward && isValidObjectId(ward)) filter.wardId = new mongoose.Types.ObjectId(ward);
  if (q) {
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: re }, { description: re }, { address: re }];
  }

  const sortMap = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    most_upvoted: { upvoteCount: -1, createdAt: -1 },
  };
  const sortObj = sortMap[sort] || sortMap.newest;

  const skip = (page - 1) * limit;
  const [issues, total] = await Promise.all([
    Issue.find(filter)
      .select('-reporterId -upvotedBy -__v')
      .sort(sortObj)
      .skip(skip)
      .limit(limit)
      .lean(),
    Issue.countDocuments(filter),
  ]);

  return {
    issues: issues.map(sanitizeIssue),
    meta: { total, page, limit, pages: Math.ceil(total / limit) },
  };
}

/**
 * Get a single issue by its MongoDB ID (public endpoint, no PII).
 */
export async function getIssueById(id) {
  if (!isValidObjectId(id)) {
    throw new AppError(404, 'NOT_FOUND', 'Issue not found');
  }
  const issue = await Issue.findOne({ _id: id, isDeleted: false })
    .select('-reporterId -upvotedBy -__v')
    .lean();
  if (!issue) throw new AppError(404, 'NOT_FOUND', 'Issue not found');
  return sanitizeIssue(issue);
}

/**
 * Get all issues submitted by the authenticated reporter.
 */
export async function getMyIssues(reporterId, { page = 1, limit = 20, status, category } = {}) {
  const filter = { reporterId, isDeleted: false };
  if (status) filter.status = status;
  if (category) filter.category = category;

  const skip = (page - 1) * limit;
  const [issues, total] = await Promise.all([
    Issue.find(filter)
      .select('-upvotedBy -__v')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Issue.countDocuments(filter),
  ]);

  return {
    issues: issues.map(sanitizeIssue),
    meta: { total, page, limit, pages: Math.ceil(total / limit) },
  };
}

/**
 * Get status history for an issue (accessible by reporter or admin).
 */
export async function getIssueHistory(issueId, requesterId, requesterRole) {
  if (!isValidObjectId(issueId)) throw new AppError(404, 'NOT_FOUND', 'Issue not found');

  const issue = await Issue.findOne({ _id: issueId, isDeleted: false }).select('reporterId').lean();
  if (!issue) throw new AppError(404, 'NOT_FOUND', 'Issue not found');

  const isOwner = issue.reporterId.toString() === requesterId.toString();
  if (!isOwner && requesterRole !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to view this history');
  }

  const history = await StatusHistory.find({ issueId })
    .sort({ createdAt: 1 })
    .select('-__v')
    .lean();

  return history.map((h) => ({
    id: h._id.toString(),
    fromStatus: h.fromStatus,
    toStatus: h.toStatus,
    note: h.note || '',
    createdAt: h.createdAt,
  }));
}

/**
 * List all active issues for administrators.
 */
export async function listAdminIssues({ status, ward, category, q, page = 1, limit = 20 }) {
  const filter = { isDeleted: false };
  if (status) filter.status = status;
  if (ward) filter.wardId = new mongoose.Types.ObjectId(ward);
  if (category) filter.category = category;
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ ticketId: pattern }, { title: pattern }];
  }

  const skip = (page - 1) * limit;
  const [issues, total] = await Promise.all([
    Issue.find(filter)
      .select('-upvotedBy -__v')
      .populate('reporterId', 'name email phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Issue.countDocuments(filter),
  ]);

  return {
    issues: issues.map(sanitizeAdminIssue),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/**
 * Get an issue and its status history for administrators.
 */
export async function getAdminIssueById(issueId) {
  if (!isValidObjectId(issueId)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid issue ID');
  }

  const issue = await Issue.findOne({ _id: issueId, isDeleted: false })
    .select('-upvotedBy -__v')
    .populate('reporterId', 'name email phone')
    .lean();
  if (!issue) throw new AppError(404, 'NOT_FOUND', 'Issue not found');

  const history = await StatusHistory.find({ issueId: issue._id })
    .select('-__v')
    .populate('changedBy', 'name email role')
    .sort({ createdAt: 1 })
    .lean();

  return {
    issue: sanitizeAdminIssue(issue),
    history: history.map(sanitizeAdminHistory),
  };
}

async function updateStatusWithTransaction({ issueId, nextStatus, changedBy, note }) {
  const session = await mongoose.startSession();
  let updatedIssue;

  try {
    await session.withTransaction(async () => {
      const issue = await Issue.findOne({ _id: issueId, isDeleted: false }).session(session);
      if (!issue) throw new AppError(404, 'NOT_FOUND', 'Issue not found');

      const fromStatus = issue.status;
      assertStatusTransition(fromStatus, nextStatus);
      issue.status = nextStatus;
      if (nextStatus === 'resolved') {
        issue.resolvedAt = new Date();
        issue.resolutionNote = note;
      }

      await issue.save({ session });
      await StatusHistory.create(
        [
          {
            issueId: issue._id,
            fromStatus,
            toStatus: nextStatus,
            changedBy,
            note,
            createdAt: issue.updatedAt,
          },
        ],
        { session }
      );
      updatedIssue = issue;
    });
  } finally {
    await session.endSession();
  }

  return updatedIssue;
}

async function updateStatusWithCompensation({ issueId, nextStatus, changedBy, note }) {
  const previous = await Issue.findOne({ _id: issueId, isDeleted: false })
    .select('status resolvedAt resolutionNote updatedAt')
    .lean();
  if (!previous) throw new AppError(404, 'NOT_FOUND', 'Issue not found');

  assertStatusTransition(previous.status, nextStatus);
  const changedAt = new Date();
  const updates = {
    status: nextStatus,
    updatedAt: changedAt,
  };
  if (nextStatus === 'resolved') {
    updates.resolvedAt = changedAt;
    updates.resolutionNote = note;
  }

  const updated = await Issue.findOneAndUpdate(
    {
      _id: issueId,
      isDeleted: false,
      status: previous.status,
      updatedAt: previous.updatedAt,
    },
    { $set: updates },
    { returnDocument: 'after', runValidators: true, timestamps: false }
  );
  if (!updated) {
    throw new AppError(409, 'STATUS_UPDATE_CONFLICT', 'Issue changed during status update');
  }

  try {
    await StatusHistory.create({
      issueId: updated._id,
      fromStatus: previous.status,
      toStatus: nextStatus,
      changedBy,
      note,
      createdAt: changedAt,
    });
  } catch (error) {
    let rollback;
    try {
      rollback = await Issue.collection.updateOne(
        { _id: updated._id, status: nextStatus, updatedAt: changedAt },
        {
          $set: {
            status: previous.status,
            resolvedAt: previous.resolvedAt ?? null,
            resolutionNote: previous.resolutionNote || '',
            updatedAt: previous.updatedAt,
          },
        }
      );
    } catch {
      throw new AppError(
        500,
        'STATUS_UPDATE_ROLLBACK_FAILED',
        'Status history could not be saved and the issue update could not be rolled back'
      );
    }

    if (rollback.matchedCount !== 1) {
      throw new AppError(
        500,
        'STATUS_UPDATE_ROLLBACK_FAILED',
        'Status history could not be saved and the issue update could not be rolled back'
      );
    }
    throw error;
  }

  return updated;
}

/**
 * Update issue status and write its history atomically when transactions are supported.
 * Standalone MongoDB uses a conditional update and compensating rollback.
 */
export async function updateAdminIssueStatus(issueId, changedBy, { status, note = '' }) {
  if (!isValidObjectId(issueId)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid issue ID');
  }

  try {
    await updateStatusWithTransaction({ issueId, nextStatus: status, changedBy, note });
  } catch (error) {
    if (!isTransactionUnsupported(error)) throw error;
    await updateStatusWithCompensation({ issueId, nextStatus: status, changedBy, note });
  }

  invalidateAnalyticsCache();
  const { issue } = await getAdminIssueById(issueId);
  return issue;
}
