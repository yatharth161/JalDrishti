import * as adminUserService from '../services/adminUser.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listUsers = asyncHandler(async (req, res) => {
  const { users, meta } = await adminUserService.listUsers(req.query);
  return sendSuccess(res, { users }, { meta });
});

export const updateUser = asyncHandler(async (req, res) => {
  const user = await adminUserService.updateUserByAdmin(req.params.id, req.user.id, req.body);
  return sendSuccess(res, { user });
});
