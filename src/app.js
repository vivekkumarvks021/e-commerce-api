const express = require("express");
const cors = require("cors");
const path = require("path");

// Common Error Handling
const AppError = require("./utils/appError");

const errorMiddleware = require("./middlewares/error.middleware");

// Routes
const { authRouter } = require("./routes/auth.route");

const { userRouter } = require("./routes/user.route");

const { productRouter } = require("./routes/product.route");

const { categoryRouter } = require("./routes/category.route");

const { cartRouter } = require("./routes/cart.route");

const { orderRouter } = require("./routes/order.route");

const { dashboardRouter } = require("./routes/dashboard.route");
const { addressRouter } = require("./routes/address.route");
const { wishlistRouter } = require("./routes/wishlist.route");
const { reviewRouter } = require("./routes/review.route");
const { couponRouter } = require("./routes/coupon.route");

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

// User Routes
app.use("/users", userRouter);

// Category Routes
app.use("/products", categoryRouter);

// Product Routes
app.use("/products", productRouter);

// Cart Routes
app.use("/carts", cartRouter);

// Order Routes
app.use("/orders", orderRouter);

// Dashboard Routes
app.use("/admin/dashboard", dashboardRouter);

app.use("/addresses", addressRouter);

app.use("/wishlist", wishlistRouter);

app.use("/reviews", reviewRouter);
app.use("/coupons", couponRouter);

// Undefined Routes
app.use((req, res, next) => {
  next(new AppError("Route not found.", 404));
});

// Global Error Handler
app.use(errorMiddleware);

module.exports = app;
