import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { changePasswordSchema, updateProfileSchema } from '../validators/auth.schema.js';

export const userRouter = Router();

userRouter.use(requireAuth);

userRouter.patch('/me', validate({ body: updateProfileSchema }), userController.updateProfile);
userRouter.patch(
  '/me/password',
  authLimiter,
  validate({ body: changePasswordSchema }),
  userController.changePassword
);
