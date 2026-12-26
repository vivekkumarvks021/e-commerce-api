const express = require("express");
const cors = require("cors");
const path = require("path");

// Middlewares
const { requireAuth } = require("./middlewares/auth.middleware");

const AppError = require("./utils/appError");

const errorMiddleware = require("./middlewares/error.middleware");

// New Routes
const { authRouter } = require("./routes/auth.route");

// Legacy Routes
// const usersRouter = require("../route/users/route");
const { userRouter } = require("./routes/user.route");
const productRoutes = require("../route/products/route");
const cartRoutes = require("../route/carts/route");
const orderRouter = require("../route/orders/route");

const app = express();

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
  express.static(path.join(__dirname, "..", "public", "images")),
);

// Health Check
app.get("/", (req, res) => {
  return res.json({
    success: true,
    message: "Server is running.",
  });
});

// Authentication Routes
app.use("/", authRouter);

// Existing Protected Routes
// app.use("/users", requireAuth, usersRouter);
app.use("/users", userRouter);

app.use("/products", requireAuth, productRoutes);

app.use("/carts", requireAuth, cartRoutes);

app.use("/orders", requireAuth, orderRouter);

// Undefined Routes
app.use((req, res, next) => {
  next(new AppError("Route not found.", 404));
});

// Global Error Handler
app.use(errorMiddleware);

module.exports = app;
