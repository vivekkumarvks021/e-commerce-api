const express = require("express");

const { allowedUsers } = require("../middlewares/allowedUsers.middleware");

const { validate } = require("../middlewares/validation.middleware");

const { placeOrderSchema } = require("../validators/order.validator");

const {
  placeOrder,
  getMyOrders,
  getAllOrders,
  getMyOrder,
  updateOrderStatus,
  cancelMyOrder,
  confirmOrderPayment,
} = require("../controllers/order.controller");

const orderRouter = express.Router();

// Place Order
orderRouter.post("/", allowedUsers(), validate(placeOrderSchema), placeOrder);

// Get Current User Orders
orderRouter.get("/me", allowedUsers(), getMyOrders);

// Get All Orders - Admin
orderRouter.get("/admin", allowedUsers("admin"), getAllOrders);

// Update Order Status - Admin
orderRouter.patch(
  "/admin/:orderId/status",
  allowedUsers("admin"),
  updateOrderStatus,
);

// Confirm COD Payment - Admin
orderRouter.patch(
  "/admin/:orderId/confirm-payment",
  allowedUsers("admin"),
  confirmOrderPayment,
);

// Get Single Order - Customer And Admin
orderRouter.get("/:orderId", allowedUsers(), getMyOrder);

// Cancel Current User Order
orderRouter.patch("/:orderId/cancel", allowedUsers(), cancelMyOrder);

module.exports = {
  orderRouter,
};
