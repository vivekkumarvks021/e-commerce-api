const checkToken = require("./auth");
const asyncMiddleware = require("./asyncMiddleware");
const dbUser = require("../models/register");

const allowedUsers = (...roles) => [
  // Authentication
  checkToken,

  // Authorization
  asyncMiddleware(async (req, res, next) => {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized access.",
      });
    }

    const user = await dbUser
      .findOne({ userId })
      .select("userId userType")
      .lean();

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found.",
      });
    }

    if (roles.length && !roles.includes(user.userType)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource.",
      });
    }

    req.user = {
      ...req.user,
      userType: user.userType,
    };

    next();
  }),
];

// module.exports = allowedUsers;
module.exports =
  require("../src/middlewares/allowedUsers.middleware").allowedUsers;
