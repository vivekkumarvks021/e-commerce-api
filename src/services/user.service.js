const bcrypt = require("bcrypt");

const User = require("../models/user.model");

const AppError = require("../utils/appError");

const { registerUser } = require("./auth.service");

// Public User Fields
const USER_FIELDS = "userId name email mobile userType -_id";

// Validate Authenticated User Identity
const validateCurrentUser = (currentUser) => {
  if (!currentUser?.userId) {
    throw new AppError("User identity not found.", 401);
  }
};

// User Access Control
const getAccessibleUserFilter = (currentUser, userId) => {
  validateCurrentUser(currentUser);

  // User Can Access Own Details
  if (currentUser.userId === userId) {
    return { userId };
  }

  // Admin Can Access Customer Details
  if (currentUser.userType === "admin") {
    return {
      userId,
      userType: "user",
    };
  }

  throw new AppError("You do not have permission to access this user.", 403);
};

// Get All Customers
const getUsers = async () => {
  return User.find({
    userType: "user",
  })
    .select(USER_FIELDS)
    .lean();
};

// Get Single User
const getUserById = async (currentUser, userId) => {
  const filter = getAccessibleUserFilter(currentUser, userId);

  const user = await User.findOne(filter).select(USER_FIELDS).lean();

  if (!user) {
    throw new AppError("User not found.", 404);
  }

  return user;
};

// Add User By Admin
const addUserByAdmin = async (payload) => {
  await registerUser(payload);
};

// Update Current User Profile
const updateMyProfile = async (currentUser, payload) => {
  validateCurrentUser(currentUser);

  const { userId } = currentUser;

  const { name, mobile } = payload;

  const updateData = {};

  // Update Name
  if (name !== undefined) {
    updateData.name = name.trim();
  }

  // Update Mobile
  if (mobile !== undefined) {
    updateData.mobile = mobile.trim();
  }

  // Validate Update Data
  if (!Object.keys(updateData).length) {
    throw new AppError("No valid fields provided for update.", 400);
  }

  // Update Authenticated User Only
  const updatedUser = await User.findOneAndUpdate(
    {
      userId,
    },
    {
      $set: updateData,
    },
    {
      new: true,

      runValidators: true,
    },
  )
    .select(USER_FIELDS)
    .lean();

  if (!updatedUser) {
    throw new AppError("User not found.", 404);
  }

  return updatedUser;
};

// Change Current User Password
const changeMyPassword = async (currentUser, payload) => {
  validateCurrentUser(currentUser);

  const { userId } = currentUser;

  const { currentPassword, newPassword } = payload;

  // Fetch Existing Password
  const user = await User.findOne({
    userId,
  })
    .select("password -_id")
    .lean();

  if (!user) {
    throw new AppError("User not found.", 404);
  }

  // Verify Current Password
  const isValidPassword = await bcrypt.compare(currentPassword, user.password);

  if (!isValidPassword) {
    throw new AppError("Current password is incorrect.", 400);
  }

  // Prevent Reusing Existing Password
  const isSamePassword = await bcrypt.compare(newPassword, user.password);

  if (isSamePassword) {
    throw new AppError(
      "New password must be different from the current password.",
      400,
    );
  }

  // Hash New Password
  const hashedPassword = await bcrypt.hash(newPassword, 10);

  // Update Password With Concurrency Protection
  const result = await User.updateOne(
    {
      userId,

      password: user.password,
    },
    {
      $set: {
        password: hashedPassword,
      },
    },
    {
      runValidators: true,
    },
  );

  if (!result.matchedCount) {
    throw new AppError("Password has already changed. Please try again.", 409);
  }
};

// Update User - Admin Management
const updateUser = async (currentUser, userId, payload) => {
  validateCurrentUser(currentUser);

  // Only Admin Can Use Generic User Update
  if (currentUser.userType !== "admin") {
    throw new AppError("You do not have permission to update this user.", 403);
  }

  const filter = getAccessibleUserFilter(currentUser, userId);

  const existingUser = await User.findOne(filter).lean();

  if (!existingUser) {
    throw new AppError("User not found.", 404);
  }

  const { name, email, mobile, password, currentPassword } = payload;

  const updateData = {};

  const isSelfUpdate = currentUser.userId === userId;

  const isEmailChanging = email !== undefined && email !== existingUser.email;

  const isPasswordChanging = password !== undefined;

  const isSensitiveUpdate = isEmailChanging || isPasswordChanging;

  // Verify Current Password For Sensitive Self Updates
  if (isSelfUpdate && isSensitiveUpdate) {
    if (!currentPassword) {
      throw new AppError("Current password is required.", 400);
    }

    const isValidPassword = await bcrypt.compare(
      currentPassword,
      existingUser.password,
    );

    if (!isValidPassword) {
      throw new AppError("Current password is incorrect.", 400);
    }

    // Prevent Concurrent Password Changes
    filter.password = existingUser.password;
  }

  // Update Name
  if (name !== undefined) {
    updateData.name = name;
  }

  // Update Email
  if (email !== undefined) {
    if (isEmailChanging) {
      const emailExists = await User.exists({
        email,

        userId: {
          $ne: userId,
        },
      });

      if (emailExists) {
        throw new AppError("Email already registered.", 409);
      }
    }

    updateData.email = email;
  }

  // Update Mobile
  if (mobile !== undefined) {
    updateData.mobile = mobile;
  }

  // Update Password
  if (password !== undefined) {
    updateData.password = await bcrypt.hash(password, 10);
  }

  // Validate Update Data
  if (!Object.keys(updateData).length) {
    throw new AppError("No valid fields provided for update.", 400);
  }

  // Save Updates
  try {
    const updatedUser = await User.findOneAndUpdate(
      filter,
      {
        $set: updateData,
      },
      {
        new: true,

        runValidators: true,
      },
    )
      .select(USER_FIELDS)
      .lean();

    if (!updatedUser) {
      throw new AppError("User details have changed. Please try again.", 409);
    }

    return updatedUser;
  } catch (error) {
    if (
      error.code === 11000 &&
      (error.keyPattern?.email || error.keyValue?.email)
    ) {
      throw new AppError("Email already registered.", 409);
    }

    throw error;
  }
};

// Delete Customer By Admin
const deleteUser = async (userId) => {
  const result = await User.deleteOne({
    userId,

    userType: "user",
  });

  if (!result.deletedCount) {
    throw new AppError("User not found.", 404);
  }
};

module.exports = {
  getUsers,
  getUserById,
  addUserByAdmin,
  updateMyProfile,
  changeMyPassword,
  updateUser,
  deleteUser,
};
