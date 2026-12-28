const mongoose = require("mongoose");

const { randomUUID, createHash } = require("node:crypto");

const Order = require("../models/order.model");

const Cart = require("../models/cart.model");

const Product = require("../models/product.model");

const AppError = require("../utils/appError");

const {
  validateUserId,
  normalizeProducts,
  generateRequestHash,
} = require("../utils/order.utils");

const {
  buildCheckoutItems,
  calculateCheckoutPricing,
} = require("../utils/checkoutPricing");

const {
  normalizeCouponCode,
  getEligibleCoupon,
} = require("./couponValidation.service");

const { redeemCoupon } = require("./couponRedemption.service");

const { formatOrder } = require("../utils/order.mapper");

const { applyStockMovement } = require("./inventory.service");

const {
  STOCK_MOVEMENT_TYPES,
  INVENTORY_STATUS,
} = require("../constants/inventory.constants");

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

// Generate Checkout Request Hash
const generateCheckoutHash = ({
  paymentMethod,
  shippingAddress,
  products,
  expectedTotalInPaise,
  couponCode,
}) => {
  const baseRequestHash = generateRequestHash({
    paymentMethod,
    shippingAddress,
    products,
    expectedTotalInPaise,
  });

  // Preserve Hash Compatibility For Non-Coupon Orders
  if (!couponCode) {
    return baseRequestHash;
  }

  // Include Coupon Code In Checkout Identity
  return createHash("sha256")
    .update(
      JSON.stringify({
        baseRequestHash,
        couponCode,
      }),
    )
    .digest("hex");
};

// Prepare Checkout Items
const prepareCheckoutItems = (cartProducts, products) => {
  try {
    return buildCheckoutItems(cartProducts, products);
  } catch (error) {
    const details = error.publicDetails;

    // Preserve Existing Stock Conflict Response
    if (
      error instanceof AppError &&
      ["PRODUCT_UNAVAILABLE", "INSUFFICIENT_STOCK"].includes(details?.code)
    ) {
      throw new AppError(error.message, 409, {
        code: details.code,

        unavailableProductIds: details.unavailableProductIds ?? [],

        stockConflicts: details.stockConflicts ?? [],
      });
    }

    throw error;
  }
};

// Deduct Order Inventory
const deductOrderInventory = async ({ items, orderId, userId, session }) => {
  // Use Consistent Product Update Order
  const sortedItems = [...items].sort((a, b) =>
    a.productId.localeCompare(b.productId),
  );

  for (const item of sortedItems) {
    try {
      await applyStockMovement({
        productId: item.productId,

        movementType: STOCK_MOVEMENT_TYPES.ORDER_PLACED,

        quantityChange: -item.quantity,

        referenceId: orderId,

        performedBy: userId,

        session,
      });
    } catch (error) {
      const details = error.publicDetails;

      // Normalize Stock Conflict Response
      if (error instanceof AppError && details?.code === "INSUFFICIENT_STOCK") {
        throw new AppError(
          "One or more products have insufficient stock.",
          409,
          {
            code: "INSUFFICIENT_STOCK",

            unavailableProductIds: [],

            stockConflicts: [
              {
                productId: item.productId,

                title: item.title,

                requestedQuantity: item.quantity,

                availableQuantity: details.availableQuantity,
              },
            ],
          },
        );
      }

      // Normalize Unavailable Product Response
      if (
        error instanceof AppError &&
        (details?.code === "PRODUCT_UNAVAILABLE" || error.statusCode === 404)
      ) {
        throw new AppError("One or more products are unavailable.", 409, {
          code: "PRODUCT_UNAVAILABLE",

          unavailableProductIds: [item.productId],

          stockConflicts: [],
        });
      }

      throw error;
    }
  }
};

// Place Order
const placeOrder = async (userId, payload) => {
  validateUserId(userId);

  const {
    checkoutRequestId,
    paymentMethod,
    expectedProducts,
    expectedTotalInPaise,
    shippingAddress,
    couponCode: rawCouponCode,
  } = payload;

  // Normalize Optional Coupon Code
  const couponCode =
    rawCouponCode === undefined ? null : normalizeCouponCode(rawCouponCode);

  const normalizedAddress = normalizeAddress(shippingAddress);

  const normalizedExpectedProducts = normalizeProducts(expectedProducts);

  // Generate Request Hash
  const requestHash = generateCheckoutHash({
    paymentMethod,

    shippingAddress: normalizedAddress,

    products: normalizedExpectedProducts,

    expectedTotalInPaise,

    couponCode,
  });

  // Generate Order ID
  const orderId = `ORD-${randomUUID()}`;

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

      // Fetch Latest Product Details
      const productIds = cart.products.map((item) => item.productId);

      const products = await Product.find({
        productId: {
          $in: productIds,
        },
      })
        .session(session)
        .lean();

      // Validate Stock & Prepare Item Snapshots
      const items = prepareCheckoutItems(cart.products, products);

      // Calculate Pricing Before Coupon
      const basePricing = calculateCheckoutPricing(items);

      // Validate Optional Coupon
      let coupon = null;

      if (couponCode) {
        try {
          coupon = await getEligibleCoupon({
            userId,

            couponCode,

            subtotalInPaise: basePricing.subtotalInPaise,

            session,
          });
        } catch (error) {
          // Normalize Invalid Coupon During Checkout
          if (
            error instanceof AppError &&
            error.publicDetails?.code === "COUPON_NOT_FOUND"
          ) {
            throw new AppError(
              "The applied coupon is no longer available.",
              409,
              error.publicDetails,
            );
          }

          throw error;
        }
      }

      // Calculate Final Order Pricing
      const pricing = calculateCheckoutPricing(items, {
        couponDiscountInPaise: coupon?.discountInPaise ?? 0,

        deliveryChargeInPaise: 0,
      });

      // Verify Expected Order Total
      if (pricing.totalInPaise !== expectedTotalInPaise) {
        throw new AppError(
          "Order pricing has changed. Please review your cart.",
          409,
          {
            code: "ORDER_PRICING_CHANGED",

            expectedTotalInPaise,

            actualTotalInPaise: pricing.totalInPaise,

            pricing,

            coupon,
          },
        );
      }

      // Deduct Inventory & Create Stock Ledger
      await deductOrderInventory({
        items,

        orderId,

        userId,

        session,
      });

      // Redeem Coupon Within Same Transaction
      if (coupon) {
        await redeemCoupon(coupon, session);
      }

      // Create Order
      const orders = await Order.create(
        [
          {
            orderId,

            userId,

            checkoutRequestId,

            requestHash,

            items,

            shippingAddress: normalizedAddress,

            // Complete Pricing Snapshot
            ...pricing,

            // Optional Coupon Snapshot
            ...(coupon ? { coupon } : {}),

            paymentMethod,

            paymentStatus: "PENDING",

            status: "PLACED",

            inventoryStatus: INVENTORY_STATUS.DEDUCTED,

            statusHistory: [
              {
                status: "PLACED",

                updatedAt: new Date(),

                updatedBy: userId,
              },
            ],
          },
        ],
        {
          session,
        },
      );

      createdOrder = orders[0];

      // Clear User Cart
      const cartUpdate = await Cart.updateOne(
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

      if (!cartUpdate.matchedCount) {
        throw new AppError("Unable to clear the current user cart.", 409);
      }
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
