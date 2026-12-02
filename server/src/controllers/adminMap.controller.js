import * as adminMapService from '../services/adminMap.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listMapIssues = asyncHandler(async (req, res) => {
  const { issues, meta } = await adminMapService.listAdminMapIssues(req.query);
  return sendSuccess(res, { issues }, { meta });
});

export const findNearbyIssues = asyncHandler(async (req, res) => {
  const { issues, meta } = await adminMapService.findNearbyAdminIssues(req.query);
  return sendSuccess(res, { issues }, { meta });
});
