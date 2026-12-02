import { z } from 'zod';
import { ISSUE_CATEGORIES, ISSUE_SEVERITIES, ISSUE_STATUSES } from '../utils/constants.js';
import {
  ALLOWED_IMAGE_FORMATS,
  MAX_IMAGE_SIZE_BYTES,
  MAX_ISSUE_IMAGES,
} from '../utils/imageUploadConstraints.js';
import { coordinatesSchema, objectIdSchema } from './common.schema.js';

const issueImageInputSchema = z
  .object({
    url: z.string().trim().url().max(2048),
    publicId: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .regex(/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/),
  })
  .extend({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    format: z.enum(ALLOWED_IMAGE_FORMATS),
    bytes: z.number().int().min(1).max(MAX_IMAGE_SIZE_BYTES),
  })
  .strict();

export const createIssueSchema = z
  .object({
    title: z.string().trim().min(5).max(100),
    category: z.enum(ISSUE_CATEGORIES),
    severity: z.enum(ISSUE_SEVERITIES),
    description: z.string().trim().min(10).max(1000),
    lat: coordinatesSchema.shape.lat,
    lng: coordinatesSchema.shape.lng,
    address: z.string().trim().max(200).optional().default(''),
    wardId: objectIdSchema.optional(),
    images: z
      .array(issueImageInputSchema)
      .max(MAX_ISSUE_IMAGES, `Maximum ${MAX_ISSUE_IMAGES} images allowed`)
      .optional()
      .default([]),
  })
  .strict();

export const updateIssueSchema = z
  .object({
    title: z.string().trim().min(5).max(100).optional(),
    category: z.enum(ISSUE_CATEGORIES).optional(),
    severity: z.enum(ISSUE_SEVERITIES).optional(),
    description: z.string().trim().min(10).max(1000).optional(),
    address: z.string().trim().max(200).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one editable field must be provided',
  });

export const listIssuesQuerySchema = z
  .object({
    status: z.enum(ISSUE_STATUSES).optional(),
    severity: z.enum(ISSUE_SEVERITIES).optional(),
    category: z.enum(ISSUE_CATEGORIES).optional(),
    ward: objectIdSchema.optional(),
    q: z.string().trim().max(100).optional(),
    sort: z.enum(['newest', 'oldest', 'most_upvoted']).optional().default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const mapIssuesQuerySchema = z
  .object({
    bbox: z
      .string()
      .trim()
      .regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d+(\.\d+)?,-?\d+(\.\d+)?$/, 'Invalid bbox format')
      .optional(),
    status: z.enum(ISSUE_STATUSES).optional(),
    severity: z.enum(ISSUE_SEVERITIES).optional(),
    category: z.enum(ISSUE_CATEGORIES).optional(),
    ward: objectIdSchema.optional(),
  })
  .strict();

export const nearbyIssuesQuerySchema = z
  .object({
    lat: coordinatesSchema.shape.lat,
    lng: coordinatesSchema.shape.lng,
    category: z.enum(ISSUE_CATEGORIES),
  })
  .strict();

export const createCommentSchema = z
  .object({
    body: z.string().trim().min(1, 'Comment cannot be empty').max(500),
  })
  .strict();
