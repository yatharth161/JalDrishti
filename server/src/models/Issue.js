import mongoose from 'mongoose';
import { ISSUE_CATEGORIES, ISSUE_SEVERITIES, ISSUE_STATUSES } from '../utils/constants.js';

const { Schema } = mongoose;

function isValidLngLat(coords) {
  if (!Array.isArray(coords) || coords.length !== 2) return false;
  const [lng, lat] = coords;
  return (
    typeof lng === 'number' &&
    typeof lat === 'number' &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

const issueImageSchema = new Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    width: { type: Number, min: 1 },
    height: { type: Number, min: 1 },
  },
  { _id: false }
);

const issueSchema = new Schema(
  {
    ticketId: {
      type: String,
      required: [true, 'Ticket ID is required'],
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [5, 'Title must be at least 5 characters'],
      maxlength: [100, 'Title must not exceed 100 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: ISSUE_CATEGORIES,
    },
    severity: {
      type: String,
      required: [true, 'Severity is required'],
      enum: ISSUE_SEVERITIES,
    },
    status: {
      type: String,
      required: true,
      enum: ISSUE_STATUSES,
      default: 'pending',
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [1000, 'Description must not exceed 1000 characters'],
    },
    images: {
      type: [issueImageSchema],
      default: [],
      validate: {
        validator(arr) {
          return Array.isArray(arr) && arr.length <= 3;
        },
        message: 'At most 3 images are allowed per issue',
      },
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: [true, 'Issue coordinates [lng, lat] are required'],
        validate: {
          validator: isValidLngLat,
          message: 'Location coordinates must be [longitude, latitude] within valid ranges',
        },
      },
    },
    address: {
      type: String,
      trim: true,
      maxlength: [200, 'Address must not exceed 200 characters'],
      default: '',
    },
    wardId: {
      type: Schema.Types.ObjectId,
      ref: 'Location',
      default: null,
    },
    wardName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: 'Unassigned',
    },
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter ID is required'],
    },
    upvotedBy: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    upvoteCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: [500, 'Resolution note must not exceed 500 characters'],
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Section 6.3 required indexes
issueSchema.index({ location: '2dsphere' });
issueSchema.index({ isDeleted: 1, status: 1, severity: 1, category: 1, createdAt: -1 });
issueSchema.index({ reporterId: 1, createdAt: -1 });
issueSchema.index({ wardId: 1, status: 1 });

export const Issue = mongoose.model('Issue', issueSchema);
