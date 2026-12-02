import * as analyticsService from '../services/analytics.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getSummary = asyncHandler(async (_req, res) => {
  return sendSuccess(res, await analyticsService.getAnalyticsSummary());
});

export const getBreakdown = asyncHandler(async (_req, res) => {
  return sendSuccess(res, await analyticsService.getAnalyticsBreakdown());
});

export const getWards = asyncHandler(async (_req, res) => {
  return sendSuccess(res, await analyticsService.getAnalyticsWards());
});

export const getTrends = asyncHandler(async (req, res) => {
  return sendSuccess(res, await analyticsService.getAnalyticsTrends(req.query.months));
});
