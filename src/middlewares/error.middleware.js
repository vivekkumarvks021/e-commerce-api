const AppError = require("../utils/appError");

const errorMiddleware = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  let statusCode = error.statusCode || error.status || 500;

  let message = error.message || "Internal server error.";

  // MongoDB Duplicate Key Error
  if (error.code === 11000) {
    statusCode = 409;
    message = "Resource already exists.";
  }

  // Mongoose Cast Error
  else if (error.name === "CastError") {
    statusCode = 400;
    message = "Invalid value provided.";
  }

  // Yup & Mongoose Validation Error
  else if (error.name === "ValidationError") {
    statusCode = 400;

    message = Array.isArray(error.errors)
      ? error.errors[0] || "Validation failed."
      : "Validation failed.";
  }

  // JWT Expired
  else if (error.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Session expired. Please login again.";
  }

  // Invalid JWT
  else if (error.name === "JsonWebTokenError") {
    statusCode = 401;
    message = "Invalid authentication token.";
  }

  // Invalid JSON Request Body
  else if (error.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON request body.";
  }

  // Validate HTTP Status Code
  if (!Number.isInteger(statusCode) || statusCode < 400 || statusCode > 599) {
    statusCode = 500;
  }

  // Internal Server Errors
  if (statusCode >= 500) {
    console.error(error);

    message = "Internal server error.";
  }

  // Additional Public Error Details
  const publicDetails =
    error instanceof AppError &&
    statusCode < 500 &&
    error.publicDetails &&
    typeof error.publicDetails === "object" &&
    !Array.isArray(error.publicDetails)
      ? error.publicDetails
      : {};

  // Send Error Response
  return res.status(statusCode).json({
    ...publicDetails,
    success: false,
    message,
  });
};

module.exports = errorMiddleware;
