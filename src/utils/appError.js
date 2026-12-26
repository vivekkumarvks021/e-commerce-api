class AppError extends Error {
  constructor(message = "Internal server error.", statusCode = 500) {
    super(message);

    this.name = "AppError";
    this.statusCode = statusCode;

    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
