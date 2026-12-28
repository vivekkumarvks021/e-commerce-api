const express = require("express");

const {
  allowedUsers,
  checkUserRole,
} = require("../middlewares/allowedUsers.middleware");

const { validate } = require("../middlewares/validation.middleware");

const {
  createCouponSchema,
  updateCouponSchema,
  updateCouponStatusSchema,
} = require("../validators/coupon.validator");

const {
  validateCouponSchema,
} = require("../validators/couponValidation.validator");

const {
  validateCoupon,
  createCoupon,
  getCouponSummary,
  getCoupons,
  getCouponById,
  updateCoupon,
  updateCouponStatus,
} = require("../controllers/coupon.controller");

const couponRouter = express.Router();

// Authentication
couponRouter.use(allowedUsers("admin", "user"));

// Validate Coupon - Customer & Admin
couponRouter.post("/validate", validate(validateCouponSchema), validateCoupon);

// Admin Only Access
couponRouter.use(checkUserRole("admin"));

// Get Coupon Summary
couponRouter.get("/admin/summary", getCouponSummary);

// Get All Coupons
couponRouter.get("/admin", getCoupons);

// Create Coupon
couponRouter.post("/admin", validate(createCouponSchema), createCoupon);

// Get Single Coupon
couponRouter.get("/admin/:couponId", getCouponById);

// Update Coupon
couponRouter.put(
  "/admin/:couponId",
  validate(updateCouponSchema),
  updateCoupon,
);

// Activate Or Deactivate Coupon
couponRouter.patch(
  "/admin/:couponId/status",
  validate(updateCouponStatusSchema),
  updateCouponStatus,
);

module.exports = {
  couponRouter,
};
