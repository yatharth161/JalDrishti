import { z } from 'zod';
import { objectIdSchema } from './common.schema.js';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must not exceed 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/\d/, 'Password must contain at least one digit');

const phoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s()]{7,20}$/, 'Invalid phone number format');

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    email: z.string().trim().email().toLowerCase(),
    password: passwordSchema,
    phone: phoneSchema.optional(),
    wardId: objectIdSchema.optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(1, 'Password is required'),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    phone: phoneSchema.or(z.literal('')).optional(),
    wardId: objectIdSchema.nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one profile field must be provided',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
  })
  .strict();
