const express = require("express");

const { register, login, getMe } = require("../controllers/auth.controller");

const { registerSchema, loginSchema } = require("../validators/auth.validator");

const { validate } = require("../middlewares/validation.middleware");

const { requireAuth } = require("../middlewares/auth.middleware");

const authRouter = express.Router();

// Public Routes
authRouter.post("/register", validate(registerSchema), register);

authRouter.post("/login", validate(loginSchema), login);

// Protected Routes
authRouter.get("/auth/me", requireAuth, getMe);

module.exports = { authRouter };
