import * as issueService from '../services/issue.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listIssues = asyncHandler(async (req, res) => {
  const { issues, meta } = await issueService.listAdminIssues(req.query);
  return sendSuccess(res, { issues }, { meta });
});

export const getIssue = asyncHandler(async (req, res) => {
  const result = await issueService.getAdminIssueById(req.params.id);
  return sendSuccess(res, result);
});

export const updateIssueStatus = asyncHandler(async (req, res) => {
  const issue = await issueService.updateAdminIssueStatus(req.params.id, req.user.id, req.body);
  return sendSuccess(res, { issue });
});
