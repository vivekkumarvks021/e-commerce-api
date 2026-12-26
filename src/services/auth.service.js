const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { randomUUID } = require("node:crypto");

const User = require("../models/user.model");

const AppError = require("../utils/appError");

const { JWT_SECRET, JWT_EXPIRES_IN } = require("../config/jwt");

// Register User
const registerUser = async (payload) => {
  const { name, email, mobile, password } = payload;

  // Check Existing User
  const existingUser = await User.exists({ email });

  if (existingUser) {
    throw new AppError("User already registered.", 409);
  }

  // Hash Password
  const hashedPassword = await bcrypt.hash(password, 10);

  // Generate Unique User ID
  const userId = `USER-${randomUUID()}`;

  // Create User
  try {
    await User.create({
      userId,
      name,
      email,
      mobile,
      password: hashedPassword,
      userType: "user",
    });
  } catch (error) {
    if (
      error.code === 11000 &&
      (error.keyPattern?.email || error.keyValue?.email)
    ) {
      throw new AppError("User already registered.", 409);
    }

    throw error;
  }
};

// Login User
const loginUser = async (payload) => {
  const { email, password } = payload;

  // Find User
  const user = await User.findOne({ email })
    .select("userId email password -_id")
    .lean();

  if (!user) {
    throw new AppError("Invalid email or password.", 400);
  }

  // Verify Password
  const validPassword = await bcrypt.compare(password, user.password);

  if (!validPassword) {
    throw new AppError("Invalid email or password.", 400);
  }

  // Generate JWT
  const token = jwt.sign(
    {
      id: user.email,
      userId: user.userId,
    },
    JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: JWT_EXPIRES_IN,
    },
  );

  return token;
};

module.exports = {
  registerUser,
  loginUser,
};
