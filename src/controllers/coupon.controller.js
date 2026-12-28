const couponService = require("../services/coupon.service");

const { validateCartCoupon } = require("../services/couponValidation.service");

// Validate Customer Coupon
const validateCoupon = async (req, res) => {
  const result = await validateCartCoupon(req.user.userId, req.body);

  return res.json({
    success: true,

    message: "Coupon applied successfully.",

    coupon: result.coupon,

    pricing: result.pricing,
  });
};

// Create Coupon
const createCoupon = async (req, res) => {
  const coupon = await couponService.createCoupon(req.user, req.body);

  return res.status(201).json({
    success: true,

    message: "Coupon created successfully.",

    coupon,
  });
};

// Get Coupon Summary - Admin
const getCouponSummary = async (req, res) => {
  const summary = await couponService.getCouponSummary(req.user);

  return res.json({
    success: true,

    summary,
  });
};

// Get All Coupons
const getCoupons = async (req, res) => {
  const result = await couponService.getCoupons(req.user, req.query);

  return res.json({
    success: true,

    coupons: result.coupons,

    pagination: result.pagination,
  });
};

// Get Single Coupon
const getCouponById = async (req, res) => {
  const { couponId } = req.params;

  const coupon = await couponService.getCouponById(req.user, couponId);

  return res.json({
    success: true,

    coupon,
  });
};

// Update Coupon
const updateCoupon = async (req, res) => {
  const { couponId } = req.params;

  const coupon = await couponService.updateCoupon(req.user, couponId, req.body);

  return res.json({
    success: true,

    message: "Coupon updated successfully.",

    coupon,
  });
};

// Update Coupon Status
const updateCouponStatus = async (req, res) => {
  const { couponId } = req.params;

  const result = await couponService.updateCouponStatus(
    req.user,
    couponId,
    req.body,
  );

  return res.json({
    success: true,

    message: result.alreadyUpdated
      ? "Coupon already has this status."
      : result.coupon.isActive
        ? "Coupon activated successfully."
        : "Coupon deactivated successfully.",

    coupon: result.coupon,

    alreadyUpdated: result.alreadyUpdated,
  });
};

module.exports = {
  validateCoupon,

  createCoupon,

  getCouponSummary,

  getCoupons,

  getCouponById,

  updateCoupon,

  updateCouponStatus,
};
