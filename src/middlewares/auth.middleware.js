const jwt = require("jsonwebtoken");

const User = require("../models/user.model");

const AppError = require("../utils/appError");

const { JWT_SECRET } = require("../config/jwt");

const requireAuth = async (req, res, next) => {
  const token = req.headers["x-access-token"];

  if (!token || typeof token !== "string") {
    throw new AppError("Authentication token is required.", 401);
  }

  let decoded;

  // Verify JWT
  try {
    decoded = jwt.verify(token, JWT_SECRET, {
      algorithms: ["HS256"],
    });

    if (
      !decoded ||
      typeof decoded.userId !== "string" ||
      !decoded.userId ||
      typeof decoded.exp !== "number"
    ) {
      throw new Error("Invalid token claims");
    }
  } catch {
    throw new AppError("Invalid or expired token.", 401);
  }

  // Fetch Current User
  const user = await User.findOne({
    userId: decoded.userId,
  })
    .select("userId name email mobile userType -_id")
    .lean();

  if (!user) {
    throw new AppError("User not found.", 401);
  }

  // Attach Authenticated User
  req.user = user;

  next();
};

module.exports = { requireAuth };
