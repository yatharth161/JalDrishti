/**
 * Send a standardized API success envelope: { success: true, data, meta? }.
 * @param {import('express').Response} res
 * @param {unknown} data
 * @param {{ status?: number, meta?: Record<string, unknown> }} [options]
 */
export function sendSuccess(res, data, { status = 200, meta } = {}) {
  const payload = {
    success: true,
    data,
  };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(status).json(payload);
}
