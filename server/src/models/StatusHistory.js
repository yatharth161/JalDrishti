import mongoose from 'mongoose';
import { ISSUE_STATUSES } from '../utils/constants.js';

const { Schema } = mongoose;

const statusHistorySchema = new Schema(
  {
    issueId: {
      type: Schema.Types.ObjectId,
      ref: 'Issue',
      required: [true, 'Issue ID is required'],
    },
    fromStatus: {
      type: String,
      enum: [null, ...ISSUE_STATUSES],
      default: null,
    },
    toStatus: {
      type: String,
      enum: ISSUE_STATUSES,
      required: [true, 'Target status is required'],
    },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Actor user ID is required'],
    },
    note: {
      type: String,
      trim: true,
      maxlength: [500, 'Status note must not exceed 500 characters'],
      default: '',
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
  },
  {
    timestamps: false,
  }
);

statusHistorySchema.index({ issueId: 1, createdAt: 1 });

// Enforce append-only semantics
for (const hook of ['updateOne', 'updateMany', 'findOneAndUpdate']) {
  statusHistorySchema.pre(hook, function preventMutation() {
    throw new Error('StatusHistory entries are append-only and cannot be modified.');
  });
}

export const StatusHistory = mongoose.model('StatusHistory', statusHistorySchema);
