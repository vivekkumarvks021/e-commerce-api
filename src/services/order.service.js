const Order = require("../models/order.model");

const AppError = require("../utils/appError");

const { ORDER_STATUS_TRANSITIONS } = require("../constants/order.constants");

const { getPagination } = require("../utils/pagination");

const {
  validateUserId,
  isValidOrderStatus,
  canCustomerCancel,
  canConfirmPayment,
} = require("../utils/order.utils");

const {
  formatOrder,
  formatAdminOrder,
  formatAdminOrderListItem,
} = require("../utils/order.mapper");

const { validateShipmentDetails } = require("../validators/order.validator");

// Admin Authorization Check
const validateAdmin = (currentUser) => {
  validateUserId(currentUser?.userId);

  if (currentUser.userType !== "admin") {
    throw new AppError(
      "You do not have permission to access this resource.",
      403,
    );
  }
};

// Get Current User Orders
const getMyOrders = async (userId, queryParams) => {
  validateUserId(userId);

  const { page, limit, skip } = getPagination(queryParams);

  const filter = { userId };

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip(skip)
      .limit(limit)
      .lean(),

    Order.countDocuments(filter),
  ]);

  return {
    orders: orders.map(formatOrder),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// Get All Orders - Admin
const getAllOrders = async (currentUser, queryParams) => {
  validateAdmin(currentUser);

  const { status = "", search = "" } = queryParams;

  const { page, limit, skip } = getPagination(queryParams, 100);

  if (
    typeof status !== "string" ||
    typeof search !== "string" ||
    search.length > 100
  ) {
    throw new AppError("Invalid query parameters.", 400);
  }

  const filter = {};

  // Filter By Status
  if (status.trim()) {
    const normalizedStatus = status.trim().toUpperCase();

    if (!isValidOrderStatus(normalizedStatus)) {
      throw new AppError("Invalid order status.", 400);
    }

    filter.status = normalizedStatus;
  }

  // Search By Order ID
  if (search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    filter.orderId = {
      $regex: escapedSearch,
      $options: "i",
    };
  }

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .select(
        "orderId userId shippingAddress.fullName totalInPaise status paymentMethod paymentStatus createdAt -_id",
      )
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip(skip)
      .limit(limit)
      .lean(),

    Order.countDocuments(filter),
  ]);

  return {
    orders: orders.map(formatAdminOrderListItem),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// Get Single Order - Customer And Admin
const getMyOrder = async (currentUser, orderId) => {
  validateUserId(currentUser?.userId);

  const { userId, userType } = currentUser;

  const isAdmin = userType === "admin";

  const filter = {
    orderId,
  };

  // Customer Can Access Only Their Own Order
  if (!isAdmin) {
    filter.userId = userId;
  }

  const order = await Order.findOne(filter).lean();

  if (!order) {
    throw new AppError("Order not found.", 404);
  }

  return isAdmin ? formatAdminOrder(order) : formatOrder(order);
};

// Common Order Status Update Helper
const applyOrderStatusUpdate = (
  filter,
  updateData,
  userId,
  now = new Date(),
) => {
  return Order.findOneAndUpdate(
    filter,
    {
      $set: updateData,

      $push: {
        statusHistory: {
          status: updateData.status,

          updatedAt: now,

          updatedBy: userId,
        },
      },
    },
    {
      new: true,
      runValidators: true,
    },
  ).lean();
};

// Update Order Status - Admin
const updateOrderStatus = async (currentUser, orderId, payload) => {
  validateAdmin(currentUser);

  const { userId } = currentUser;

  const { status, shipment } = payload || {};

  if (typeof status !== "string") {
    throw new AppError("Invalid order status.", 400);
  }

  const normalizedStatus = status.trim().toUpperCase();

  if (!isValidOrderStatus(normalizedStatus)) {
    throw new AppError("Invalid order status.", 400);
  }

  // Fetch Existing Order
  const order = await Order.findOne({
    orderId,
  }).lean();

  if (!order) {
    throw new AppError("Order not found.", 404);
  }

  // Handle Same Status
  if (order.status === normalizedStatus) {
    return {
      message: "Order already has this status.",

      order: formatAdminOrder(order),
    };
  }

  const allowedStatuses = ORDER_STATUS_TRANSITIONS.get(order.status) || [];

  // Validate Status Transition
  if (!allowedStatuses.includes(normalizedStatus)) {
    throw new AppError(
      `Order status cannot be changed from ${order.status} to ${normalizedStatus}.`,
      409,
    );
  }

  const now = new Date();

  const updateData = {
    status: normalizedStatus,
  };

  // Shipment Details Required
  if (normalizedStatus === "SHIPPED") {
    const shipmentDetails = validateShipmentDetails(shipment);

    updateData["shipment.courierName"] = shipmentDetails.courierName;

    updateData["shipment.trackingNumber"] = shipmentDetails.trackingNumber;

    updateData["shipment.estimatedDeliveryDate"] =
      shipmentDetails.estimatedDeliveryDate;

    updateData["shipment.shippedAt"] = now;
  }

  // Record Delivery Date
  if (normalizedStatus === "DELIVERED") {
    updateData["shipment.deliveredAt"] = now;
  }

  // Update Order With Concurrency Protection
  const updatedOrder = await applyOrderStatusUpdate(
    {
      orderId,

      status: order.status,
    },
    updateData,
    userId,
    now,
  );

  if (!updatedOrder) {
    throw new AppError(
      "Order status has changed. Please refresh and try again.",
      409,
    );
  }

  return {
    message: "Order status updated successfully.",

    order: formatAdminOrder(updatedOrder),
  };
};

// Cancel Current User Order
const cancelMyOrder = async (userId, orderId) => {
  validateUserId(userId);

  // Customer Ownership Check
  const order = await Order.findOne({
    orderId,
    userId,
  }).lean();

  if (!order) {
    throw new AppError("Order not found.", 404);
  }

  // Prevent Duplicate Cancellation
  if (order.status === "CANCELLED") {
    return {
      message: "Order already cancelled.",

      order: formatOrder(order),
    };
  }

  // Validate Cancellation
  if (!canCustomerCancel(order)) {
    throw new AppError("This order can no longer be cancelled.", 409);
  }

  // Cancel Order Atomically
  const updatedOrder = await applyOrderStatusUpdate(
    {
      orderId,

      userId,

      status: order.status,

      paymentMethod: "COD",

      paymentStatus: "PENDING",
    },
    {
      status: "CANCELLED",
    },
    userId,
  );

  if (!updatedOrder) {
    throw new AppError(
      "Order details have changed. Please refresh and try again.",
      409,
    );
  }

  return {
    message: "Order cancelled successfully.",

    order: formatOrder(updatedOrder),
  };
};

// Confirm COD Payment - Admin
const confirmOrderPayment = async (currentUser, orderId) => {
  validateAdmin(currentUser);

  const { userId } = currentUser;

  // Get Existing Order
  const order = await Order.findOne({
    orderId,
  }).lean();

  if (!order) {
    throw new AppError("Order not found.", 404);
  }

  // Only COD Payment
  if (order.paymentMethod !== "COD") {
    throw new AppError(
      "Payment confirmation is only available for COD orders.",
      400,
    );
  }

  // Order Must Be Delivered
  if (order.status !== "DELIVERED") {
    throw new AppError(
      "Order must be delivered before confirming payment.",
      409,
    );
  }

  // Prevent Duplicate Confirmation
  if (order.paymentStatus === "PAID") {
    return {
      message: "Payment already confirmed.",

      order: formatAdminOrder(order),
    };
  }

  // Validate Payment Eligibility
  if (!canConfirmPayment(order)) {
    throw new AppError("Payment cannot be confirmed.", 409);
  }

  // Confirm Payment Atomically
  const updatedOrder = await Order.findOneAndUpdate(
    {
      orderId,

      status: "DELIVERED",

      paymentMethod: "COD",

      paymentStatus: "PENDING",
    },
    {
      $set: {
        paymentStatus: "PAID",

        paymentConfirmedAt: new Date(),

        paymentConfirmedBy: userId,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  ).lean();

  // Handle Concurrent Payment Confirmation
  if (!updatedOrder) {
    const confirmedOrder = await Order.findOne({
      orderId,

      status: "DELIVERED",

      paymentMethod: "COD",

      paymentStatus: "PAID",
    }).lean();

    if (confirmedOrder) {
      return {
        message: "Payment already confirmed.",

        order: formatAdminOrder(confirmedOrder),
      };
    }

    throw new AppError(
      "Payment details have changed. Please refresh and try again.",
      409,
    );
  }

  return {
    message: "Payment confirmed successfully.",

    order: formatAdminOrder(updatedOrder),
  };
};

module.exports = {
  getMyOrders,
  getAllOrders,
  getMyOrder,
  updateOrderStatus,
  cancelMyOrder,
  confirmOrderPayment,
};
