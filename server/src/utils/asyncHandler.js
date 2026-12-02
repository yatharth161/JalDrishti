/**
 * Wrap an async Express route handler so rejected promises forward to next(err).
 * @param {Function} fn Express handler function
 * @returns {Function} Wrapped Express handler
 */
export function asyncHandler(fn) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
