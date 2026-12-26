const express = require("express");

const { allowedUsers } = require("../middlewares/allowedUsers.middleware");

const { validate } = require("../middlewares/validation.middleware");

const { registerSchema } = require("../validators/auth.validator");

const { updateUserSchema } = require("../validators/user.validator");

const {
  getUsers,
  getUserById,
  addUserByAdmin,
  updateUser,
  deleteUser,
} = require("../controllers/user.controller");

const userRouter = express.Router();

// Get All Users - Admin
userRouter.get("/", allowedUsers("admin"), getUsers);

// Add User - Admin
userRouter.post(
  "/",
  allowedUsers("admin"),
  validate(registerSchema),
  addUserByAdmin,
);

// Get Single User
userRouter.get("/:userId", allowedUsers("admin", "user"), getUserById);

// Update User
userRouter.put(
  "/:userId",
  allowedUsers("admin", "user"),
  validate(updateUserSchema),
  updateUser,
);

// Delete User - Admin
userRouter.delete("/:userId", allowedUsers("admin"), deleteUser);

module.exports = { userRouter };
