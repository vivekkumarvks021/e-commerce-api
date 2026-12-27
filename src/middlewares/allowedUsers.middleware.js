const { requireAuth } = require("./auth.middleware");

const AppError = require("../utils/appError");

// Authorization Middleware
const checkUserRole = (...roles) => {
  return (req, res, next) => {
    // Validate Authenticated User
    if (!req.user?.userId) {
      throw new AppError("Unauthorized access.", 401);
    }

    // Validate User Role
    if (roles.length > 0 && !roles.includes(req.user.userType)) {
      throw new AppError(
        "You do not have permission to access this resource.",
        403,
      );
    }

    next();
  };
};

// Authentication + Authorization Middleware
const allowedUsers = (...roles) => [requireAuth, checkUserRole(...roles)];

module.exports = {
  allowedUsers,
  checkUserRole,
};
