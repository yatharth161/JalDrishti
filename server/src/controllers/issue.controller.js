import * as issueService from '../services/issue.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const createIssue = asyncHandler(async (req, res) => {
  const issue = await issueService.createIssue(req.body, req.user.id);
  return sendSuccess(res, { issue }, { status: 201 });
});

export const listPublicIssues = asyncHandler(async (req, res) => {
  const { issues, meta } = await issueService.listPublicIssues(req.query);
  return sendSuccess(res, { issues }, { meta });
});

export const getIssueById = asyncHandler(async (req, res) => {
  const issue = await issueService.getIssueById(req.params.id);
  return sendSuccess(res, { issue });
});

export const getMyIssues = asyncHandler(async (req, res) => {
  const { issues, meta } = await issueService.getMyIssues(req.user.id, req.query);
  return sendSuccess(res, { issues }, { meta });
});

export const getIssueHistory = asyncHandler(async (req, res) => {
  const history = await issueService.getIssueHistory(req.params.id, req.user.id, req.user.role);
  return sendSuccess(res, { history });
});
