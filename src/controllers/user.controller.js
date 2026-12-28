const userService = require("../services/user.service");

// Get All Users
const getUsers = async (req, res) => {
  const users = await userService.getUsers();

  return res.json({
    success: true,

    users,
  });
};

// Get Single User
const getUserById = async (req, res) => {
  const { userId } = req.params;

  const user = await userService.getUserById(req.user, userId);

  return res.json({
    success: true,

    user: [user],
  });
};

// Add User By Admin
const addUserByAdmin = async (req, res) => {
  await userService.addUserByAdmin(req.body);

  return res.json({
    success: true,

    message: "User Added successfully.",
  });
};

// Update Current User Profile
const updateMyProfile = async (req, res) => {
  const user = await userService.updateMyProfile(req.user, req.body);

  return res.json({
    success: true,

    message: "Profile updated successfully.",

    user,
  });
};

// Change Current User Password
const changeMyPassword = async (req, res) => {
  await userService.changeMyPassword(req.user, req.body);

  return res.json({
    success: true,

    message: "Password changed successfully.",
  });
};

// Update User - Admin
const updateUser = async (req, res) => {
  const { userId } = req.params;

  await userService.updateUser(req.user, userId, req.body);

  return res.json({
    success: true,

    message: "User details updated.",
  });
};

// Delete User
const deleteUser = async (req, res) => {
  const { userId } = req.params;

  await userService.deleteUser(userId);

  return res.json({
    success: true,

    message: "User Deleted.",
  });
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
