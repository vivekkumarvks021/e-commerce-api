const jwt = require("jsonwebtoken");

const dbRegister = require("../models/register");

const { JWT_SECRET } = require("../config/jwt");

const checkToken = async (req, res, next) => {
  const token = req.headers["x-access-token"];

  if (!token || typeof token !== "string") {
    return res.status(401).json({
      success: false,
      message: "Authentication token is required.",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(token, JWT_SECRET, {
      algorithms: ["HS256"],
    });

    if (
      !decoded ||
      typeof decoded.id !== "string" ||
      typeof decoded.exp !== "number"
    ) {
      throw new Error("Invalid token claims");
    }
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token.",
    });
  }

  try {
    const user = await dbRegister
      .findOne({
        email: decoded.id,
      })
      .select("userId name email mobile userType -_id")
      .lean();

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found.",
      });
    }

    req.user = user;

    next();
  } catch (error) {
    next(error);
  }
};

// module.exports = checkToken;
module.exports = require("../src/middlewares/auth.middleware").requireAuth;
