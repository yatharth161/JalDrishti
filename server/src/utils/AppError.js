export class AppError extends Error {
  /**
   * Application-level operational error rendered by the central error middleware.
   * @param {number} status HTTP status code
   * @param {string} code Machine-readable error code
   * @param {string} message Human-readable error message
   * @param {Array<{field: string, message: string}>} [details] Optional validation details
   */
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, this.constructor);
  }
}
