import { z } from 'zod';
import { ISSUE_CATEGORIES, ISSUE_STATUSES, ROLES } from '../utils/constants.js';
import { objectIdSchema } from './common.schema.js';

const adminMapDateSchema = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);

export const adminIssuesQuerySchema = z
  .object({
    status: z.enum(ISSUE_STATUSES).optional(),
    ward: objectIdSchema.optional(),
    category: z.enum(ISSUE_CATEGORIES).optional(),
    q: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const adminIssueMapQuerySchema = z
  .object({
    status: z.enum(ISSUE_STATUSES).optional(),
    category: z.enum(ISSUE_CATEGORIES).optional(),
    ward: objectIdSchema.optional(),
    startDate: adminMapDateSchema.optional(),
    endDate: adminMapDateSchema.optional(),
    limit: z.coerce.number().int().min(1).max(500).default(500),
  })
  .strict()
  .superRefine((query, ctx) => {
    if (query.startDate && query.endDate) {
      const start = new Date(query.startDate).getTime();
      const end = new Date(query.endDate).getTime();
      const inclusiveEnd = /^\d{4}-\d{2}-\d{2}$/.test(query.endDate)
        ? end + 24 * 60 * 60 * 1000 - 1
        : end;

      if (start > inclusiveEnd) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endDate'],
          message: 'End date must be on or after start date',
        });
      }
    }
  });

export const adminNearbyIssuesQuerySchema = z
  .object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    radius: z.coerce.number().min(0.01).max(50),
  })
  .strict();

export const updateIssueStatusSchema = z
  .object({
    status: z.enum(ISSUE_STATUSES),
    note: z.string().trim().max(500).optional().default(''),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.status === 'resolved' && (!data.note || data.note.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message: 'A resolution note (at least 3 characters) is required when resolving an issue',
      });
    }
  });

export const adminUpdateUserSchema = z
  .object({
    role: z.enum(Object.values(ROLES)).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide role or isActive to update',
  });

export const adminUsersQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    role: z.enum(Object.values(ROLES)).optional(),
    isActive: z.enum(['true', 'false']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
