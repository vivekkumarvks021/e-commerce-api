const { createHash } = require("node:crypto");

const {
  ORDER_STATUSES,
  ORDER_STATUS_TRANSITIONS,
  COURIER_TRACKING_URLS,
} = require("../constants/order.constants");

const AppError = require("./appError");

// Validate User Identity
const validateUserId = (userId) => {
  if (!userId) {
    throw new AppError("User identity not found.", 401);
  }
};

// Validate Order Status
const isValidOrderStatus = (status) => ORDER_STATUSES.includes(status);

// Normalize Products
const normalizeProducts = (products) =>
  products
    .map(({ productId, quantity }) => ({
      productId,
      quantity: Number(quantity),
    }))
    .sort((a, b) => a.productId.localeCompare(b.productId));

// Generate Checkout Request Hash
const generateRequestHash = (payload) =>
  createHash("sha256").update(JSON.stringify(payload)).digest("hex");

// Get Courier Tracking URL
const getCourierTrackingUrl = (courierName) => {
  if (typeof courierName !== "string") {
    return null;
  }

  return COURIER_TRACKING_URLS.get(courierName.trim().toLowerCase()) || null;
};

// Customer Cancellation Eligibility
const canCustomerCancel = (order) => {
  const allowedStatuses = ORDER_STATUS_TRANSITIONS.get(order.status) || [];

  return (
    order.paymentMethod === "COD" &&
    order.paymentStatus === "PENDING" &&
    allowedStatuses.includes("CANCELLED")
  );
};

// Payment Confirmation Eligibility
const canConfirmPayment = (order) =>
  order.status === "DELIVERED" &&
  order.paymentMethod === "COD" &&
  order.paymentStatus === "PENDING";

module.exports = {
  validateUserId,
  isValidOrderStatus,
  normalizeProducts,
  generateRequestHash,
  getCourierTrackingUrl,
  canCustomerCancel,
  canConfirmPayment,
};
