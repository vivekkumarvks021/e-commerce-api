const { registerUser, loginUser } = require("../services/auth.service");

// Register Controller
const register = async (req, res) => {
  await registerUser(req.body);

  return res.json({
    success: true,
    message: "Registered successfully.",
  });
};

// Login Controller
const login = async (req, res) => {
  const token = await loginUser(req.body);

  return res.json({
    success: true,
    message: "Login successfully.",
    token,
  });
};

// Get Current User
const getMe = (req, res) => {
  return res.json({
    success: true,
    user: req.user,
  });
};

module.exports = {
  register,
  login,
  getMe,
};
