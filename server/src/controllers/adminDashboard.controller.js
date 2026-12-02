import * as adminDashboardService from '../services/adminDashboard.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getOverview = asyncHandler(async (_req, res) => {
  const overview = await adminDashboardService.getAdminDashboardOverview();
  return sendSuccess(res, overview);
});
