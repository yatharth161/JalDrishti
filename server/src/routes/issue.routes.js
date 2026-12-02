import { Router } from 'express';
import {
  createIssue,
  listPublicIssues,
  getIssueById,
  getMyIssues,
  getIssueHistory,
} from '../controllers/issue.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamsSchema, paginationQuerySchema } from '../validators/common.schema.js';
import { createIssueSchema, listIssuesQuerySchema } from '../validators/issue.schema.js';
import { z } from 'zod';
import { ISSUE_CATEGORIES, ISSUE_STATUSES } from '../utils/constants.js';

export const issueRouter = Router();

// Public: list issues
issueRouter.get('/', validate({ query: listIssuesQuerySchema }), listPublicIssues);

// Public: get single issue
issueRouter.get('/:id', validate({ params: idParamsSchema }), getIssueById);

// Authenticated: create issue
issueRouter.post('/', requireAuth, validate({ body: createIssueSchema }), createIssue);

// Authenticated: my reports
const myIssuesQuerySchema = paginationQuerySchema
  .extend({
    status: z.enum(ISSUE_STATUSES).optional(),
    category: z.enum(ISSUE_CATEGORIES).optional(),
  })
  .strict();

issueRouter.get('/my/reports', requireAuth, validate({ query: myIssuesQuerySchema }), getMyIssues);

// Authenticated: issue history
issueRouter.get('/:id/history', requireAuth, validate({ params: idParamsSchema }), getIssueHistory);
