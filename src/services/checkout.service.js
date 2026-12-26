const mongoose = require("mongoose");

const Order = require("../models/order.model");

const Cart = require("../models/cart.model");

const Product = require("../models/product.model");

const AppError = require("../utils/appError");

const { convertPriceToPaise } = require("../utils/price");

const {
  validateUserId,
  normalizeProducts,
  generateRequestHash,
} = require("../utils/order.utils");

const { formatOrder } = require("../utils/order.mapper");

// Normalize Shipping Address
const normalizeAddress = (shippingAddress) => ({
  fullName: shippingAddress.fullName,

  mobile: shippingAddress.mobile,

  addressLine1: shippingAddress.addressLine1,

  addressLine2: shippingAddress.addressLine2 ?? "",

  city: shippingAddress.city,

  state: shippingAddress.state,

  pinCode: shippingAddress.pinCode,

  country: shippingAddress.country,
});

// Place Order
const placeOrder = async (userId, payload) => {
  validateUserId(userId);

  const {
    checkoutRequestId,
    paymentMethod,
    expectedProducts,
    expectedTotalInPaise,
    shippingAddress,
  } = payload;

  const normalizedAddress = normalizeAddress(shippingAddress);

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
      const existingOrder = await Order.findOne({
        userId,
        checkoutRequestId,
      }).session(session);

      if (existingOrder) {
        if (existingOrder.requestHash !== requestHash) {
          throw new AppError("Checkout request ID has already been used.", 409);
        }

        createdOrder = existingOrder;

        alreadyPlaced = true;

        return;
      }

      alreadyPlaced = false;

      // Fetch Current User Cart
      const cart = await Cart.findOne({
        userId,
      })
        .session(session)
        .lean();

      if (!cart || !cart.products.length) {
        throw new AppError("Your cart is empty.", 409);
      }

      // Verify Cart Snapshot
      const normalizedCartProducts = normalizeProducts(cart.products);

      if (
        JSON.stringify(normalizedCartProducts) !==
        JSON.stringify(normalizedExpectedProducts)
      ) {
        throw new AppError(
          "Your cart has changed. Please review your cart.",
          409,
        );
      }

      // Fetch Product Details
      const productIds = cart.products.map((item) => item.productId);

      const products = await Product.find({
        productId: {
          $in: productIds,
        },
      })
        .session(session)
        .lean();

      const productMap = new Map(
        products.map((product) => [product.productId, product]),
      );

      // Prepare Order Item Snapshots
      const items = cart.products.map((cartItem) => {
        const product = productMap.get(cartItem.productId);

        if (!product) {
          throw new AppError("One or more products are unavailable.", 409);
        }

        const quantity = Number(cartItem.quantity);

        if (!Number.isSafeInteger(quantity) || quantity < 1) {
          throw new AppError("Invalid product quantity.", 409);
        }

        const unitPriceInPaise = convertPriceToPaise(product.price);

        const totalInPaise = unitPriceInPaise * quantity;

        if (!Number.isSafeInteger(totalInPaise)) {
          throw new AppError("Invalid order amount.", 409);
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
        throw new AppError("Invalid order total.", 409);
      }

      // Verify Expected Order Total
      if (totalInPaise !== expectedTotalInPaise) {
        throw new AppError(
          "Product prices have changed. Please review your cart.",
          409,
        );
      }

      // Create Order
      const orders = await Order.create(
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
      await Cart.updateOne(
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
        {
          session,
        },
      );
    });

    return {
      alreadyPlaced,

      order: formatOrder(createdOrder),
    };
  } catch (error) {
    // Handle Concurrent Duplicate Requests
    if (error.code === 11000) {
      const existingOrder = await Order.findOne({
        userId,
        checkoutRequestId,
      });

      if (existingOrder) {
        if (existingOrder.requestHash !== requestHash) {
          throw new AppError("Checkout request ID has already been used.", 409);
        }

        return {
          alreadyPlaced: true,

          order: formatOrder(existingOrder),
        };
      }
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

module.exports = {
  placeOrder,
};
