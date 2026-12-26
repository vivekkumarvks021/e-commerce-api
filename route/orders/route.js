const express = require("express");

const validate = require("../../middleware/validation");
const asyncMiddleware = require("../../middleware/asyncMiddleware");
const allowedUsers = require("../../middleware/allowedUsers");

const {
  placeOrderSchema,
  placeOrder,
  getMyOrders,
  getAllOrders,
  getMyOrder,
  updateOrderStatus,
  cancelMyOrder,
  confirmOrderPayment,
} = require("./order");

const router = express.Router();

// Place Order
router.post(
  "/",
  allowedUsers(),
  validate(placeOrderSchema),
  asyncMiddleware(placeOrder),
);

// Get Current User Orders
router.get("/me", allowedUsers(), asyncMiddleware(getMyOrders));

// Get All Orders - Admin
router.get("/admin", allowedUsers("admin"), asyncMiddleware(getAllOrders));

// Update Order Status - Admin
router.patch(
  "/admin/:orderId/status",
  allowedUsers("admin"),
  asyncMiddleware(updateOrderStatus),
);

// Get Single Order - Customer & Admin
router.get("/:orderId", allowedUsers(), asyncMiddleware(getMyOrder));
router.patch(
  "/:orderId/cancel",
  allowedUsers(),
  asyncMiddleware(cancelMyOrder),
);

router.patch(
  "/admin/:orderId/confirm-payment",
  allowedUsers("admin"),
  asyncMiddleware(confirmOrderPayment),
);

module.exports = router;
