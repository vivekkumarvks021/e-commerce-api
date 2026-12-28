const express = require("express");

const {
  allowedUsers,
  checkUserRole,
} = require("../middlewares/allowedUsers.middleware");

const { validate } = require("../middlewares/validation.middleware");

const { registerSchema } = require("../validators/auth.validator");

const { updateUserSchema } = require("../validators/user.validator");

const {
  updateProfileSchema,
  changePasswordSchema,
} = require("../validators/profile.validator");

const {
  getUsers,
  getUserById,
  addUserByAdmin,
  updateMyProfile,
  changeMyPassword,
  updateUser,
  deleteUser,
} = require("../controllers/user.controller");

const userRouter = express.Router();

// Authentication & Authorization
userRouter.use(allowedUsers("admin", "user"));

// Update Current User Profile
userRouter.patch("/me", validate(updateProfileSchema), updateMyProfile);

// Change Current User Password
userRouter.patch(
  "/me/password",
  validate(changePasswordSchema),
  changeMyPassword,
);

// Get Single User
userRouter.get("/:userId", getUserById);

// Admin Only Access
userRouter.use(checkUserRole("admin"));

// Get All Customers
userRouter.get("/", getUsers);

// Add User By Admin
userRouter.post("/", validate(registerSchema), addUserByAdmin);

// Update User By Admin
userRouter.put("/:userId", validate(updateUserSchema), updateUser);

// Delete Customer By Admin
userRouter.delete("/:userId", deleteUser);

module.exports = {
  userRouter,
};
