require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const { connectDB } = require("./config/db");

const checkToken = require("./middleware/auth");
const validate = require("./middleware/validation");
const asyncMiddleware = require("./middleware/asyncMiddleware");
const error = require("./middleware/error");
const { getMe } = require("./route/auth/me");

// Routes
const register = require("./route/auth/register");
const login = require("./route/auth/login");
const usersRouter = require("./route/users/route");
const productRoutes = require("./route/products/route");
const cartRoutes = require("./route/carts/route");
const orderRouter = require("./route/orders/route");

const app = express();

const PORT = process.env.PORT || 3000;

// CORS Configuration
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:4200",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "x-access-token"],
  }),
);

// Body Parser
app.use(express.json());

// Static Images
app.use(
  "/public/images",
  express.static(path.join(__dirname, "public", "images")),
);

app.get("/auth/me", checkToken, getMe);

// Health Check
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Server is running.",
  });
});

// Authentication Routes
app.post(
  "/register",
  validate(register.registerSchema),
  asyncMiddleware(register.register),
);

app.post("/login", validate(login.loginSchema), asyncMiddleware(login.login));

// Protected Routes
app.use("/users", checkToken, usersRouter);

app.use("/products", checkToken, productRoutes);

app.use("/carts", checkToken, cartRoutes);
app.use("/products", checkToken, productRoutes);
app.use("/orders", checkToken, orderRouter);
// Global Error Handler
app.use(error);

// Start Server
const startServer = async () => {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (err) {
    console.error("Server startup failed:", err.message);
    process.exit(1);
  }
};

startServer();
