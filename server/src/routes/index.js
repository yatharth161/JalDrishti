import { Router } from 'express';
import { env } from '../config/env.js';
import { getDbStatus } from '../config/db.js';
import { sendSuccess } from '../utils/response.js';
import { analyticsRouter } from './analytics.routes.js';
import { adminRouter } from './admin.routes.js';
import { authRouter } from './auth.routes.js';
import { issueRouter } from './issue.routes.js';
import { locationRouter } from './location.routes.js';
import { uploadRouter } from './upload.routes.js';
import { userRouter } from './user.routes.js';

export const apiRouter = Router();

/**
 * Shared liveness payload handler for GET /healthz and GET /api/v1/healthz.
 */
export function healthCheckHandler(_req, res) {
  return sendSuccess(res, {
    status: 'ok',
    service: 'jaldrishti-api',
    environment: env.nodeEnv,
    db: getDbStatus(),
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}

/**
 * Readiness handler for hosting providers that need the database before routing traffic.
 */
export function readinessCheckHandler(_req, res) {
  const db = getDbStatus();
  if (db !== 'connected') {
    return res.status(503).json({
      success: false,
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Service is not ready.',
      },
    });
  }

  return sendSuccess(res, {
    status: 'ready',
    service: 'jaldrishti-api',
    db,
    timestamp: new Date().toISOString(),
  });
}

apiRouter.get('/', (_req, res) => {
  return sendSuccess(res, {
    name: 'JalDrishti API',
    version: 'v1',
    status: 'operational',
  });
});

apiRouter.get('/healthz', healthCheckHandler);
apiRouter.get('/readyz', readinessCheckHandler);

apiRouter.use('/auth', authRouter);
apiRouter.use('/users', userRouter);
apiRouter.use('/analytics', analyticsRouter);
apiRouter.use('/admin', adminRouter);
apiRouter.use('/locations', locationRouter);
apiRouter.use('/issues', issueRouter);
apiRouter.use('/uploads', uploadRouter);
