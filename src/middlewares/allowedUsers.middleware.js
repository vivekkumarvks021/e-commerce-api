const { requireAuth } = require("./auth.middleware");

const AppError = require("../utils/appError");

const allowedUsers = (...roles) => [
  // Authentication
  requireAuth,

  // Authorization
  (req, res, next) => {
    if (!req.user?.userId) {
      throw new AppError("Unauthorized access.", 401);
    }

    if (roles.length && !roles.includes(req.user.userType)) {
      throw new AppError(
        "You do not have permission to access this resource.",
        403,
      );
    }

    next();
  },
];

module.exports = { allowedUsers };
