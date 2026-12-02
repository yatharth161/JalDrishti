import { AppError } from '../utils/AppError.js';

/**
 * Validate req.body, req.query, and/or req.params against Zod schemas.
 * Returns 400 VALIDATION_ERROR with field-level details on failure.
 * @param {{ body?: import('zod').ZodTypeAny, query?: import('zod').ZodTypeAny, params?: import('zod').ZodTypeAny }} schemas
 */
export function validate(schemas) {
  return function validateRequest(req, _res, next) {
    const details = [];
    const validated = {};

    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;

      const parsed = schema.safeParse(req[part]);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const pathStr = issue.path.join('.');
          details.push({
            field: pathStr ? `${part}.${pathStr}` : part,
            message: issue.message,
          });
        }
      } else {
        validated[part] = parsed.data;
        req[part] = parsed.data;
      }
    }

    if (details.length > 0) {
      return next(new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', details));
    }

    req.validated = validated;
    return next();
  };
}
