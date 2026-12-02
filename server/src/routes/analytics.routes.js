import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller.js';
import { validate } from '../middleware/validate.js';
import { analyticsTrendsQuerySchema } from '../validators/analytics.schema.js';

export const analyticsRouter = Router();

analyticsRouter.get('/summary', analyticsController.getSummary);
analyticsRouter.get('/breakdown', analyticsController.getBreakdown);
analyticsRouter.get('/wards', analyticsController.getWards);
analyticsRouter.get(
  '/trends',
  validate({ query: analyticsTrendsQuerySchema }),
  analyticsController.getTrends
);
