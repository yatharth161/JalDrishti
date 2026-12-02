import * as userService from '../services/user.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await userService.updateOwnProfile(req.user.id, req.body);
  return sendSuccess(res, { user });
});

export const changePassword = asyncHandler(async (req, res) => {
  await userService.changeOwnPassword(req.user.id, req.body);
  return sendSuccess(res, { message: 'Password updated successfully' });
});
