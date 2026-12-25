const mongoose = require("mongoose");
const Yup = require("yup");
const { createHash } = require("node:crypto");

const dbOrder = require("../../models/order");
const dbCart = require("../../models/cart");
const dbProducts = require("../../models/product");

// Request Validation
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

// Custom Order Error
class OrderError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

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

// Format Order Response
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
          productId: { $in: productIds },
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

// Get Current User's Order
const getMyOrder = async (req, res) => {
  const userId = req.user?.userId;
  const { orderId } = req.params;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "User identity not found.",
    });
  }

  const order = await dbOrder.findOne({
    orderId,
    userId,
  });

  if (!order) {
    return res.status(404).json({
      success: false,
      message: "Order not found.",
    });
  }

  res.json({
    success: true,
    order: formatOrder(order),
  });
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

  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 10);

  const skip = (page - 1) * limit;

  if (
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(limit) ||
    page < 1 ||
    limit < 1 ||
    limit > 50 ||
    !Number.isSafeInteger(skip)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid pagination parameters.",
    });
  }

  const filter = { userId };

  const [orders, total] = await Promise.all([
    dbOrder
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    dbOrder.countDocuments(filter),
  ]);

  res.json({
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

module.exports = {
  placeOrder,
  getMyOrder,
  placeOrderSchema,
  getMyOrders,
};
