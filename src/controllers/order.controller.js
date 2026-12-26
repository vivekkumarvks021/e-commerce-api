const checkoutService = require("../services/checkout.service");

const orderService = require("../services/order.service");

// Place Order
const placeOrder = async (req, res) => {
  const result = await checkoutService.placeOrder(req.user.userId, req.body);

  return res.status(result.alreadyPlaced ? 200 : 201).json({
    success: true,

    message: result.alreadyPlaced
      ? "Order already placed."
      : "Order placed successfully.",

    order: result.order,
  });
};

// Get Current User Orders
const getMyOrders = async (req, res) => {
  const result = await orderService.getMyOrders(req.user.userId, req.query);

  return res.json({
    success: true,
    ...result,
  });
};

// Get All Orders - Admin
const getAllOrders = async (req, res) => {
  const result = await orderService.getAllOrders(req.user, req.query);

  return res.json({
    success: true,
    ...result,
  });
};

// Get Single Order - Customer And Admin
const getMyOrder = async (req, res) => {
  const { orderId } = req.params;

  const order = await orderService.getMyOrder(req.user, orderId);

  return res.json({
    success: true,
    order,
  });
};

// Update Order Status - Admin
const updateOrderStatus = async (req, res) => {
  const { orderId } = req.params;

  const result = await orderService.updateOrderStatus(
    req.user,
    orderId,
    req.body,
  );

  return res.json({
    success: true,
    ...result,
  });
};

// Cancel Current User Order
const cancelMyOrder = async (req, res) => {
  const { orderId } = req.params;

  const result = await orderService.cancelMyOrder(req.user.userId, orderId);

  return res.json({
    success: true,
    ...result,
  });
};

// Confirm COD Payment - Admin
const confirmOrderPayment = async (req, res) => {
  const { orderId } = req.params;

  const result = await orderService.confirmOrderPayment(req.user, orderId);

  return res.json({
    success: true,
    ...result,
  });
};

module.exports = {
  placeOrder,
  getMyOrders,
  getAllOrders,
  getMyOrder,
  updateOrderStatus,
  cancelMyOrder,
  confirmOrderPayment,
};
