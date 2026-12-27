const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");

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

// Validate Checkout Stock
const validateCheckoutStock = (cartProducts, productMap) => {
  const unavailableProductIds = [];

  const stockConflicts = [];

  for (const cartItem of cartProducts) {
    const product = productMap.get(cartItem.productId);

    const quantity = Number(cartItem.quantity);

    // Validate Quantity
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new AppError("Invalid product quantity.", 409);
    }

    // Validate Product Availability
    if (!product || product.isActive === false) {
      unavailableProductIds.push(cartItem.productId);

      continue;
    }

    // Get Current Available Stock
    const availableQuantity =
      Number.isSafeInteger(product.stockQuantity) && product.stockQuantity >= 0
        ? product.stockQuantity
        : 0;

    // Validate Requested Quantity
    if (quantity > availableQuantity) {
      stockConflicts.push({
        productId: product.productId,

        title: product.title,

        requestedQuantity: quantity,

        availableQuantity,
      });
    }
  }

  // Handle Availability & Stock Conflicts
  if (unavailableProductIds.length > 0 || stockConflicts.length > 0) {
    const hasUnavailableProducts = unavailableProductIds.length > 0;

    throw new AppError(
      hasUnavailableProducts
        ? "One or more products are unavailable."
        : "One or more products have insufficient stock.",

      409,

      {
        code: hasUnavailableProducts
          ? "PRODUCT_UNAVAILABLE"
          : "INSUFFICIENT_STOCK",

        unavailableProductIds,

        stockConflicts,
      },
    );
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
        throw new AppError(
          "One or more products are unavailable.",

          409,

          {
            code: "PRODUCT_UNAVAILABLE",

            unavailableProductIds: [item.productId],

            stockConflicts: [],
          },
        );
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
  } = payload;

  const normalizedAddress = normalizeAddress(shippingAddress);

  const normalizedExpectedProducts = normalizeProducts(expectedProducts);

  // Generate Request Hash
  const requestHash = generateRequestHash({
    paymentMethod,

    shippingAddress: normalizedAddress,

    products: normalizedExpectedProducts,

    expectedTotalInPaise,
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

      // Validate Current Stock
      validateCheckoutStock(cart.products, productMap);

      // Prepare Order Item Snapshots
      const items = cart.products.map((cartItem) => {
        const product = productMap.get(cartItem.productId);

        const quantity = Number(cartItem.quantity);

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

      // Deduct Inventory & Create Stock Ledger
      await deductOrderInventory({
        items,
        orderId,
        userId,
        session,
      });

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

            subtotalInPaise,

            deliveryChargeInPaise,

            totalInPaise,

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
