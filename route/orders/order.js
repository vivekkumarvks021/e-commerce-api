const mongoose = require("mongoose");
const Yup = require("yup");
const { createHash } = require("node:crypto");

const dbOrder = require("../../models/order");
const dbCart = require("../../models/cart");
const dbProducts = require("../../models/product");

// Order Status Configuration
const ORDER_STATUSES = dbOrder.schema.path("status")?.enumValues || [];

const supportsProcessing = ORDER_STATUSES.includes("PROCESSING");

const ORDER_STATUS_TRANSITIONS = new Map([
  ["PLACED", ["CONFIRMED", "CANCELLED"]],

  ["CONFIRMED", [supportsProcessing ? "PROCESSING" : "SHIPPED", "CANCELLED"]],

  ["PROCESSING", ["SHIPPED", "CANCELLED"]],

  ["SHIPPED", ["OUT_FOR_DELIVERY", "DELIVERED"]],

  ["OUT_FOR_DELIVERY", ["DELIVERED"]],

  ["DELIVERED", []],

  ["CANCELLED", []],
]);

// Courier Tracking Configuration
const COURIER_TRACKING_URLS = new Map([
  ["delhivery", "https://www.delhivery.com/tracking"],

  ["dtdc", "https://www.dtdc.com/track-your-shipment/"],
]);

// Validate Order Status
const isValidOrderStatus = (status) => {
  if (ORDER_STATUSES.length) {
    return ORDER_STATUSES.includes(status);
  }

  return ORDER_STATUS_TRANSITIONS.has(status);
};

// Custom Order Error
class OrderError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Check Payment Confirmation Eligibility
const canConfirmPayment = (order) =>
  order.status === "DELIVERED" &&
  order.paymentMethod === "COD" &&
  order.paymentStatus === "PENDING";

// Get Courier Tracking URL
const getCourierTrackingUrl = (courierName) => {
  if (typeof courierName !== "string") {
    return null;
  }

  return COURIER_TRACKING_URLS.get(courierName.trim().toLowerCase()) || null;
};

// Validate Shipment Details
const validateShipmentDetails = (shipment) => {
  if (!shipment || typeof shipment !== "object" || Array.isArray(shipment)) {
    throw new OrderError(400, "Shipment details are required.");
  }

  const { courierName, trackingNumber, estimatedDeliveryDate } = shipment;

  if (
    typeof courierName !== "string" ||
    courierName.trim().length < 2 ||
    courierName.trim().length > 100
  ) {
    throw new OrderError(400, "Valid courier name is required.");
  }

  if (
    typeof trackingNumber !== "string" ||
    !trackingNumber.trim() ||
    trackingNumber.trim().length > 150
  ) {
    throw new OrderError(400, "Valid tracking number is required.");
  }

  if (
    typeof estimatedDeliveryDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(estimatedDeliveryDate)
  ) {
    throw new OrderError(400, "Valid estimated delivery date is required.");
  }

  const deliveryDate = new Date(`${estimatedDeliveryDate}T00:00:00.000Z`);

  if (
    Number.isNaN(deliveryDate.getTime()) ||
    deliveryDate.toISOString().slice(0, 10) !== estimatedDeliveryDate
  ) {
    throw new OrderError(400, "Invalid estimated delivery date.");
  }

  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  if (estimatedDeliveryDate < today) {
    throw new OrderError(400, "Estimated delivery date cannot be in the past.");
  }

  return {
    courierName: courierName.trim(),
    trackingNumber: trackingNumber.trim(),
    estimatedDeliveryDate: deliveryDate,
  };
};

// Place Order Request Validation
const placeOrderSchema = Yup.object()
  .shape({
    checkoutRequestId: Yup.string().uuid().required(),

    paymentMethod: Yup.string().oneOf(["COD"]).required(),

    expectedTotalInPaise: Yup.number()
      .integer()
      .min(0)
      .max(Number.MAX_SAFE_INTEGER)
      .required(),

    expectedProducts: Yup.array()
      .of(
        Yup.object()
          .shape({
            productId: Yup.string().required(),

            quantity: Yup.number()
              .integer()
              .min(1)
              .max(Number.MAX_SAFE_INTEGER)
              .required(),
          })
          .required(),
      )
      .min(1)
      .max(100)
      .required()
      .test(
        "unique-products",
        "Duplicate products are not allowed.",
        (products) =>
          !products ||
          new Set(products.map((item) => item?.productId)).size ===
            products.length,
      ),

    shippingAddress: Yup.object()
      .shape({
        fullName: Yup.string().trim().min(2).required(),

        mobile: Yup.string()
          .matches(/^[6-9]\d{9}$/)
          .required(),

        addressLine1: Yup.string().trim().min(5).required(),

        addressLine2: Yup.string().trim().optional(),

        city: Yup.string().trim().required(),

        state: Yup.string().trim().required(),

        pinCode: Yup.string()
          .matches(/^[1-9]\d{5}$/)
          .required(),

        country: Yup.string().oneOf(["India"]).required(),
      })
      .required(),
  })
  .strict();

// Common Pagination Helper
const getPagination = (query, maxLimit = 50) => {
  const rawPage = query.page ?? "1";
  const rawLimit = query.limit ?? "10";

  if (
    typeof rawPage !== "string" ||
    typeof rawLimit !== "string" ||
    !/^\d+$/.test(rawPage) ||
    !/^\d+$/.test(rawLimit)
  ) {
    throw new OrderError(400, "Invalid pagination parameters.");
  }

  const page = Number(rawPage);
  const limit = Number(rawLimit);
  const skip = (page - 1) * limit;

  if (
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(limit) ||
    !Number.isSafeInteger(skip) ||
    page < 1 ||
    limit < 1 ||
    limit > maxLimit
  ) {
    throw new OrderError(400, "Invalid pagination parameters.");
  }

  return {
    page,
    limit,
    skip,
  };
};

// Normalize Cart Products
const normalizeProducts = (products) =>
  products
    .map(({ productId, quantity }) => ({
      productId,
      quantity: Number(quantity),
    }))
    .sort((a, b) => a.productId.localeCompare(b.productId));

// Convert Price To Paise
const convertPriceToPaise = (price) => {
  const value = String(price).trim();

  if (!/^\d+(\.\d{1,2})?$/.test(value)) {
    throw new OrderError(409, "Invalid product price.");
  }

  const [rupees, paise = ""] = value.split(".");

  const amount = BigInt(rupees) * 100n + BigInt(paise.padEnd(2, "0"));

  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new OrderError(409, "Invalid product amount.");
  }

  return Number(amount);
};

// Create Request Fingerprint
const generateRequestHash = (payload) =>
  createHash("sha256").update(JSON.stringify(payload)).digest("hex");

// Format Status History
const formatStatusHistory = (order) => {
  const history = (order.statusHistory || []).map((item) => ({
    status: item.status,
    updatedAt: item.updatedAt,
  }));

  // Handle Existing Orders
  const hasPlacedStatus = history.some((item) => item.status === "PLACED");

  if (!hasPlacedStatus && order.createdAt) {
    history.unshift({
      status: "PLACED",
      updatedAt: order.createdAt,
    });
  }

  return history;
};

// Format Shipment Details
const formatShipment = (shipment) => {
  if (!shipment) {
    return null;
  }

  return {
    courierName: shipment.courierName ?? null,

    trackingNumber: shipment.trackingNumber ?? null,

    trackingUrl: getCourierTrackingUrl(shipment.courierName),

    shippedAt: shipment.shippedAt ?? null,

    estimatedDeliveryDate: shipment.estimatedDeliveryDate ?? null,

    deliveredAt: shipment.deliveredAt ?? null,
  };
};

// Check Customer Cancellation Eligibility
const canCustomerCancel = (order) => {
  const allowedStatuses = ORDER_STATUS_TRANSITIONS.get(order.status) || [];

  return (
    order.paymentMethod === "COD" &&
    order.paymentStatus === "PENDING" &&
    allowedStatuses.includes("CANCELLED")
  );
};

// Format Customer Order Response
const formatOrder = (order) => ({
  orderId: order.orderId,

  items: order.items,

  shippingAddress: order.shippingAddress,

  subtotalInPaise: order.subtotalInPaise,

  deliveryChargeInPaise: order.deliveryChargeInPaise,

  totalInPaise: order.totalInPaise,

  status: order.status,

  paymentMethod: order.paymentMethod,

  paymentStatus: order.paymentStatus,

  paymentConfirmedAt: order.paymentConfirmedAt ?? null,

  createdAt: order.createdAt,

  statusHistory: formatStatusHistory(order),

  shipment: formatShipment(order.shipment),

  canCancel: canCustomerCancel(order),
});

// Format Admin Order Response
const formatAdminOrder = (order) => ({
  ...formatOrder(order),

  userId: order.userId,

  allowedNextStatuses: (
    ORDER_STATUS_TRANSITIONS.get(order.status) || []
  ).filter(isValidOrderStatus),

  canConfirmPayment: canConfirmPayment(order),

  paymentConfirmedBy: order.paymentConfirmedBy ?? null,
});

// Format Admin Order List Item
const formatAdminOrderListItem = (order) => ({
  orderId: order.orderId,

  userId: order.userId,

  customerName: order.shippingAddress?.fullName,

  totalInPaise: order.totalInPaise,

  status: order.status,

  paymentMethod: order.paymentMethod,

  paymentStatus: order.paymentStatus,

  createdAt: order.createdAt,
});

// Place Order
const placeOrder = async (req, res) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "User identity not found.",
    });
  }

  const {
    checkoutRequestId,
    paymentMethod,
    expectedProducts,
    expectedTotalInPaise,
    shippingAddress,
  } = req.body;

  const normalizedAddress = {
    fullName: shippingAddress.fullName,

    mobile: shippingAddress.mobile,

    addressLine1: shippingAddress.addressLine1,

    addressLine2: shippingAddress.addressLine2 ?? "",

    city: shippingAddress.city,

    state: shippingAddress.state,

    pinCode: shippingAddress.pinCode,

    country: shippingAddress.country,
  };

  const normalizedExpectedProducts = normalizeProducts(expectedProducts);

  const requestHash = generateRequestHash({
    paymentMethod,
    shippingAddress: normalizedAddress,
    products: normalizedExpectedProducts,
    expectedTotalInPaise,
  });

  const session = await mongoose.startSession();

  let createdOrder;
  let alreadyPlaced = false;

  try {
    await session.withTransaction(async () => {
      // Prevent Duplicate Order
      const existingOrder = await dbOrder
        .findOne({
          userId,
          checkoutRequestId,
        })
        .session(session);

      if (existingOrder) {
        if (existingOrder.requestHash !== requestHash) {
          throw new OrderError(
            409,
            "Checkout request ID has already been used.",
          );
        }

        createdOrder = existingOrder;
        alreadyPlaced = true;

        return;
      }

      alreadyPlaced = false;

      // Fetch Current User Cart
      const cart = await dbCart.findOne({ userId }).session(session).lean();

      if (!cart || !cart.products.length) {
        throw new OrderError(409, "Your cart is empty.");
      }

      // Verify Cart Snapshot
      const normalizedCartProducts = normalizeProducts(cart.products);

      if (
        JSON.stringify(normalizedCartProducts) !==
        JSON.stringify(normalizedExpectedProducts)
      ) {
        throw new OrderError(
          409,
          "Your cart has changed. Please review your cart.",
        );
      }

      // Fetch Product Details
      const productIds = cart.products.map((item) => item.productId);

      const products = await dbProducts
        .find({
          productId: {
            $in: productIds,
          },
        })
        .session(session)
        .lean();

      const productMap = new Map(
        products.map((product) => [product.productId, product]),
      );

      // Prepare Order Items
      const items = cart.products.map((cartItem) => {
        const product = productMap.get(cartItem.productId);

        if (!product) {
          throw new OrderError(409, "One or more products are unavailable.");
        }

        const quantity = Number(cartItem.quantity);

        if (!Number.isSafeInteger(quantity) || quantity < 1) {
          throw new OrderError(409, "Invalid product quantity.");
        }

        const unitPriceInPaise = convertPriceToPaise(product.price);

        const totalInPaise = unitPriceInPaise * quantity;

        if (!Number.isSafeInteger(totalInPaise)) {
          throw new OrderError(409, "Invalid order amount.");
        }

        return {
          productId: product.productId,

          title: product.title,

          productImage: product.productImage,

          quantity,

          unitPriceInPaise,

          totalInPaise,
        };
      });

      // Calculate Order Amount
      const subtotalInPaise = items.reduce(
        (total, item) => total + item.totalInPaise,
        0,
      );

      const deliveryChargeInPaise = 0;

      const totalInPaise = subtotalInPaise + deliveryChargeInPaise;

      if (!Number.isSafeInteger(totalInPaise)) {
        throw new OrderError(409, "Invalid order total.");
      }

      // Verify Expected Order Total
      if (totalInPaise !== expectedTotalInPaise) {
        throw new OrderError(
          409,
          "Product prices have changed. Please review your cart.",
        );
      }

      // Create Order
      const orders = await dbOrder.create(
        [
          {
            userId,

            checkoutRequestId,

            requestHash,

            items,

            shippingAddress: normalizedAddress,

            subtotalInPaise,

            deliveryChargeInPaise,

            totalInPaise,

            paymentMethod,

            paymentStatus: "PENDING",

            status: "PLACED",

            statusHistory: [
              {
                status: "PLACED",
                updatedAt: new Date(),
                updatedBy: userId,
              },
            ],
          },
        ],
        { session },
      );

      createdOrder = orders[0];

      // Clear User Cart
      await dbCart.updateOne(
        {
          _id: cart._id,
          userId,
        },
        {
          $set: {
            products: [],
            date: new Date(),
          },
        },
        { session },
      );
    });

    return res.status(alreadyPlaced ? 200 : 201).json({
      success: true,

      message: alreadyPlaced
        ? "Order already placed."
        : "Order placed successfully.",

      order: formatOrder(createdOrder),
    });
  } catch (error) {
    // Handle Concurrent Duplicate Requests
    if (error.code === 11000) {
      const existingOrder = await dbOrder.findOne({
        userId,
        checkoutRequestId,
      });

      if (existingOrder) {
        if (existingOrder.requestHash !== requestHash) {
          return res.status(409).json({
            success: false,

            message: "Checkout request ID has already been used.",
          });
        }

        return res.json({
          success: true,

          message: "Order already placed.",

          order: formatOrder(existingOrder),
        });
      }
    }

    if (error instanceof OrderError) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

// Get Current User Orders
const getMyOrders = async (req, res) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "User identity not found.",
    });
  }

  let pagination;

  try {
    pagination = getPagination(req.query);
  } catch (error) {
    if (error instanceof OrderError) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    throw error;
  }

  const { page, limit, skip } = pagination;

  const filter = { userId };

  const [orders, total] = await Promise.all([
    dbOrder
      .find(filter)
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip(skip)
      .limit(limit)
      .lean(),

    dbOrder.countDocuments(filter),
  ]);

  return res.json({
    success: true,

    orders: orders.map(formatOrder),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
};

// Get All Orders - Admin
const getAllOrders = async (req, res) => {
  const { status = "", search = "" } = req.query;

  let pagination;

  try {
    pagination = getPagination(req.query, 100);
  } catch (error) {
    if (error instanceof OrderError) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    throw error;
  }

  const { page, limit, skip } = pagination;

  if (
    typeof status !== "string" ||
    typeof search !== "string" ||
    search.length > 100
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid query parameters.",
    });
  }

  const filter = {};

  // Status Filter
  if (status.trim()) {
    const normalizedStatus = status.trim().toUpperCase();

    if (!isValidOrderStatus(normalizedStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order status.",
      });
    }

    filter.status = normalizedStatus;
  }

  // Search by Order ID
  if (search.trim()) {
    const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    filter.orderId = {
      $regex: escapedSearch,
      $options: "i",
    };
  }

  const [orders, totalOrders] = await Promise.all([
    dbOrder
      .find(filter)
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

    dbOrder.countDocuments(filter),
  ]);

  return res.json({
    success: true,

    orders: orders.map(formatAdminOrderListItem),

    pagination: {
      page,
      limit,
      total: totalOrders,
      totalPages: Math.ceil(totalOrders / limit),
    },
  });
};

// Common Order Details - Customer & Admin
const getMyOrder = async (req, res) => {
  const userId = req.user?.userId;
  const userType = req.user?.userType;

  const { orderId } = req.params;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "User identity not found.",
    });
  }

  const isAdmin = userType === "admin";

  const filter = { orderId };

  // Customer can access only their own order
  if (!isAdmin) {
    filter.userId = userId;
  }

  const order = await dbOrder.findOne(filter).lean();

  if (!order) {
    return res.status(404).json({
      success: false,
      message: "Order not found.",
    });
  }

  return res.json({
    success: true,

    order: isAdmin ? formatAdminOrder(order) : formatOrder(order),
  });
};

// Common Order Status Update Helper
const applyOrderStatusUpdate = (
  filter,
  updateData,
  userId,
  now = new Date(),
) => {
  return dbOrder.findOneAndUpdate(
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
  );
};

// Update Order Status - Admin
const updateOrderStatus = async (req, res) => {
  const { orderId } = req.params;

  const { status, shipment } = req.body || {};

  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "User identity not found.",
    });
  }

  if (typeof status !== "string") {
    return res.status(400).json({
      success: false,
      message: "Invalid order status.",
    });
  }

  const normalizedStatus = status.trim().toUpperCase();

  // Validate Requested Status
  if (!isValidOrderStatus(normalizedStatus)) {
    return res.status(400).json({
      success: false,
      message: "Invalid order status.",
    });
  }

  // Fetch Existing Order
  const order = await dbOrder.findOne({ orderId }).lean();

  if (!order) {
    return res.status(404).json({
      success: false,
      message: "Order not found.",
    });
  }

  // Handle Same Status
  if (order.status === normalizedStatus) {
    return res.json({
      success: true,

      message: "Order already has this status.",

      order: formatAdminOrder(order),
    });
  }

  const allowedStatuses = ORDER_STATUS_TRANSITIONS.get(order.status) || [];

  // Validate Status Transition
  if (!allowedStatuses.includes(normalizedStatus)) {
    return res.status(409).json({
      success: false,

      message:
        `Order status cannot be changed from ` +
        `${order.status} to ${normalizedStatus}.`,
    });
  }

  const now = new Date();

  const updateData = {
    status: normalizedStatus,
  };

  // Shipment Details Required
  if (normalizedStatus === "SHIPPED") {
    let shipmentDetails;

    try {
      shipmentDetails = validateShipmentDetails(shipment);
    } catch (error) {
      if (error instanceof OrderError) {
        return res.status(error.status).json({
          success: false,
          message: error.message,
        });
      }

      throw error;
    }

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

  // Update Order with Concurrency Protection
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
    return res.status(409).json({
      success: false,

      message: "Order status has changed. Please refresh and try again.",
    });
  }

  return res.json({
    success: true,

    message: "Order status updated successfully.",

    order: formatAdminOrder(updatedOrder),
  });
};

// Cancel Current User Order
const cancelMyOrder = async (req, res) => {
  const userId = req.user?.userId;

  const { orderId } = req.params;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "User identity not found.",
    });
  }

  // Customer Ownership Check
  const order = await dbOrder
    .findOne({
      orderId,
      userId,
    })
    .lean();

  if (!order) {
    return res.status(404).json({
      success: false,
      message: "Order not found.",
    });
  }

  // Prevent Duplicate Cancellation
  if (order.status === "CANCELLED") {
    return res.json({
      success: true,

      message: "Order already cancelled.",

      order: formatOrder(order),
    });
  }

  // Validate Cancellation
  if (!canCustomerCancel(order)) {
    return res.status(409).json({
      success: false,

      message: "This order can no longer be cancelled.",
    });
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
    return res.status(409).json({
      success: false,

      message: "Order details have changed. Please refresh and try again.",
    });
  }

  return res.json({
    success: true,

    message: "Order cancelled successfully.",

    order: formatOrder(updatedOrder),
  });
};

// Confirm COD Payment - Admin
const confirmOrderPayment = async (req, res) => {
  const userId = req.user?.userId;

  const { orderId } = req.params;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "User identity not found.",
    });
  }

  // Admin Authorization
  if (req.user.userType !== "admin") {
    return res.status(403).json({
      success: false,

      message: "You do not have permission to confirm payments.",
    });
  }

  // Fetch Existing Order
  const order = await dbOrder.findOne({ orderId }).lean();

  if (!order) {
    return res.status(404).json({
      success: false,

      message: "Order not found.",
    });
  }

  // Only COD Payments Can Be Confirmed
  if (order.paymentMethod !== "COD") {
    return res.status(400).json({
      success: false,

      message: "Payment confirmation is only available for COD orders.",
    });
  }

  // Order Must Be Delivered
  if (order.status !== "DELIVERED") {
    return res.status(409).json({
      success: false,

      message: "Order must be delivered before confirming payment.",
    });
  }

  // Prevent Duplicate Payment Confirmation
  if (order.paymentStatus === "PAID") {
    return res.json({
      success: true,

      message: "Payment already confirmed.",

      order: formatAdminOrder(order),
    });
  }

  // Validate Payment Confirmation
  if (!canConfirmPayment(order)) {
    return res.status(409).json({
      success: false,

      message: "Payment cannot be confirmed.",
    });
  }

  // Confirm Payment Atomically
  const updatedOrder = await dbOrder.findOneAndUpdate(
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
  );

  // Handle Concurrent Payment Confirmation
  if (!updatedOrder) {
    const confirmedOrder = await dbOrder
      .findOne({
        orderId,
        status: "DELIVERED",
        paymentMethod: "COD",
        paymentStatus: "PAID",
      })
      .lean();

    if (confirmedOrder) {
      return res.json({
        success: true,

        message: "Payment already confirmed.",

        order: formatAdminOrder(confirmedOrder),
      });
    }

    return res.status(409).json({
      success: false,

      message: "Payment details have changed. Please refresh and try again.",
    });
  }

  return res.json({
    success: true,

    message: "Payment confirmed successfully.",

    order: formatAdminOrder(updatedOrder),
  });
};

module.exports = {
  placeOrderSchema,
  placeOrder,
  getMyOrders,
  getAllOrders,
  getMyOrder,
  updateOrderStatus,
  cancelMyOrder,
  confirmOrderPayment,
};
