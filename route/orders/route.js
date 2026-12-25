const express = require("express");

const validate = require("../../middleware/validation");
const asyncMiddleware = require("../../middleware/asyncMiddleware");

const order = require("./order");

const router = express.Router();

router.post(
  "/",
  validate(order.placeOrderSchema),
  asyncMiddleware(order.placeOrder),
);

router.get("/me", asyncMiddleware(order.getMyOrders));

router.get("/:orderId", asyncMiddleware(order.getMyOrder));

module.exports = router;
