import { Router } from 'express';
import * as adminDashboardController from '../controllers/adminDashboard.controller.js';
import * as adminIssueController from '../controllers/adminIssue.controller.js';
import * as adminMapController from '../controllers/adminMap.controller.js';
import * as adminUserController from '../controllers/adminUser.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../utils/constants.js';
import {
  adminIssuesQuerySchema,
  adminIssueMapQuerySchema,
  adminNearbyIssuesQuerySchema,
  adminUpdateUserSchema,
  adminUsersQuerySchema,
  updateIssueStatusSchema,
} from '../validators/admin.schema.js';
import { idParamsSchema } from '../validators/common.schema.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(ROLES.ADMIN));

adminRouter.get('/dashboard/overview', adminDashboardController.getOverview);
adminRouter.get(
  '/issues',
  validate({ query: adminIssuesQuerySchema }),
  adminIssueController.listIssues
);
adminRouter.get(
  '/issues/map',
  validate({ query: adminIssueMapQuerySchema }),
  adminMapController.listMapIssues
);
adminRouter.get(
  '/issues/nearby',
  validate({ query: adminNearbyIssuesQuerySchema }),
  adminMapController.findNearbyIssues
);
adminRouter.get('/issues/:id', validate({ params: idParamsSchema }), adminIssueController.getIssue);
adminRouter.patch(
  '/issues/:id/status',
  validate({ params: idParamsSchema, body: updateIssueStatusSchema }),
  adminIssueController.updateIssueStatus
);

adminRouter.get(
  '/users',
  validate({ query: adminUsersQuerySchema }),
  adminUserController.listUsers
);
adminRouter.patch(
  '/users/:id',
  validate({ params: idParamsSchema, body: adminUpdateUserSchema }),
  adminUserController.updateUser
);
