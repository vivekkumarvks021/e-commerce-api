const Yup = require("yup");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const dbRegister = require("../../models/register");
const { JWT_SECRET, JWT_EXPIRES_IN } = require("../../config/jwt");

const loginSchema = Yup.object().shape({
  email: Yup.string().email().required(),
  password: Yup.string().required(),
});

const login = async (req, res) => {
  const { email, password } = req.body;

  const user = await dbRegister.findOne({ email });

  if (!user) {
    return res.status(400).json({
      success: false,
      message: "Invalid email or password.",
    });
  }

  const validPassword = await bcrypt.compare(password, user.password);

  if (!validPassword) {
    return res.status(400).json({
      success: false,
      message: "Invalid email or password.",
    });
  }

  const token = jwt.sign(
    {
      id: user.email,
    },
    JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: JWT_EXPIRES_IN,
    },
  );

  return res.json({
    success: true,
    message: "Login successfully.",
    token,
  });
};

module.exports = {
  login,
  loginSchema,
};
