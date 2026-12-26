class AppError extends Error {
  constructor(
    message = "Internal server error.",
    statusCode = 500,
    publicDetails = {},
  ) {
    super(message);

    this.name = "AppError";
    this.statusCode = statusCode;
    this.publicDetails = publicDetails;

    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
