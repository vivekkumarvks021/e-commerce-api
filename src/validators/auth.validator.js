const Yup = require("yup");

// Register Validation
const registerSchema = Yup.object().shape({
  name: Yup.string().min(3).required(),

  email: Yup.string().email().required(),

  mobile: Yup.string().required(),

  password: Yup.string().required(),
});

// Login Validation
const loginSchema = Yup.object().shape({
  email: Yup.string().email().required(),

  password: Yup.string().required(),
});

module.exports = {
  registerSchema,
  loginSchema,
};
