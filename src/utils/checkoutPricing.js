const AppError = require("./appError");

const { parseProductAmountInPaise } = require("./productPricing");

// Convert BigInt To Safe Money Amount
const toSafeAmount = (amount) => {
  if (amount < 0n || amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new AppError("Invalid order amount.", 409);
  }

  return Number(amount);
};

// Prepare Order Item Snapshots
const buildCheckoutItems = (cartProducts, products) => {
  const productMap = new Map(
    products.map((product) => [product.productId, product]),
  );

  const items = [];

  const unavailableProductIds = [];

  const stockConflicts = [];

  for (const cartItem of cartProducts) {
    const product = productMap.get(cartItem.productId);

    // Check Product Availability
    if (!product || product.isActive === false) {
      unavailableProductIds.push(cartItem.productId);

      continue;
    }

    const quantity = Number(cartItem.quantity);

    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new AppError("Invalid product quantity.", 409);
    }

    // Check Product Stock
    const availableQuantity =
      Number.isSafeInteger(product.stockQuantity) && product.stockQuantity >= 0
        ? product.stockQuantity
        : 0;

    if (quantity > availableQuantity) {
      stockConflicts.push({
        productId: product.productId,

        title: product.title,

        requestedQuantity: quantity,

        availableQuantity,
      });

      continue;
    }

    // Selling Price
    const unitPriceInPaise = parseProductAmountInPaise(product.price);

    // MRP
    const unitMrpInPaise = parseProductAmountInPaise(
      product.mrp ?? product.price,
    );

    // Validate Product Pricing
    if (
      unitPriceInPaise === null ||
      unitMrpInPaise === null ||
      unitPriceInPaise > unitMrpInPaise
    ) {
      throw new AppError("One or more products have invalid pricing.", 409, {
        productId: product.productId,
      });
    }

    // Calculate Selling Total
    const totalInPaise = toSafeAmount(
      BigInt(unitPriceInPaise) * BigInt(quantity),
    );

    // Calculate MRP Total
    const mrpTotalInPaise = toSafeAmount(
      BigInt(unitMrpInPaise) * BigInt(quantity),
    );

    // Calculate Product Level Discount
    const productDiscountInPaise = mrpTotalInPaise - totalInPaise;

    items.push({
      productId: product.productId,

      title: product.title,

      productImage: product.productImage,

      quantity,

      unitPriceInPaise,

      unitMrpInPaise,

      totalInPaise,

      mrpTotalInPaise,

      productDiscountInPaise,
    });
  }

  // Handle Unavailable Products
  if (unavailableProductIds.length > 0) {
    throw new AppError("One or more products are unavailable.", 409, {
      code: "PRODUCT_UNAVAILABLE",

      unavailableProductIds,

      stockConflicts,
    });
  }

  // Handle Insufficient Stock
  if (stockConflicts.length > 0) {
    throw new AppError("One or more products have insufficient stock.", 409, {
      code: "INSUFFICIENT_STOCK",

      stockConflicts,
    });
  }

  return items;
};

// Calculate Complete Order Pricing
const calculateCheckoutPricing = (
  items,
  { couponDiscountInPaise = 0, deliveryChargeInPaise = 0 } = {},
) => {
  if (!items.length) {
    throw new AppError("Your cart is empty.", 409);
  }

  // Validate Additional Amounts
  if (
    !Number.isSafeInteger(couponDiscountInPaise) ||
    couponDiscountInPaise < 0 ||
    !Number.isSafeInteger(deliveryChargeInPaise) ||
    deliveryChargeInPaise < 0
  ) {
    throw new AppError("Invalid order pricing.", 409);
  }

  // Calculate MRP Subtotal
  const mrpSubtotalInPaise = toSafeAmount(
    items.reduce((total, item) => total + BigInt(item.mrpTotalInPaise), 0n),
  );

  // Calculate Selling Subtotal
  const subtotalInPaise = toSafeAmount(
    items.reduce((total, item) => total + BigInt(item.totalInPaise), 0n),
  );

  if (mrpSubtotalInPaise < subtotalInPaise) {
    throw new AppError("Invalid product pricing.", 409);
  }

  // Calculate Product Discount
  const productDiscountInPaise = mrpSubtotalInPaise - subtotalInPaise;

  // Prevent Excessive Coupon Discount
  if (couponDiscountInPaise > subtotalInPaise) {
    throw new AppError("Coupon discount cannot exceed subtotal.", 409);
  }

  // Calculate Final Payable Amount
  const totalInPaise = toSafeAmount(
    BigInt(subtotalInPaise) +
      BigInt(deliveryChargeInPaise) -
      BigInt(couponDiscountInPaise),
  );

  // Calculate Total Savings
  const totalSavingsInPaise = toSafeAmount(
    BigInt(productDiscountInPaise) + BigInt(couponDiscountInPaise),
  );

  return {
    mrpSubtotalInPaise,

    subtotalInPaise,

    productDiscountInPaise,

    couponDiscountInPaise,

    deliveryChargeInPaise,

    totalInPaise,

    totalSavingsInPaise,
  };
};

module.exports = {
  buildCheckoutItems,
  calculateCheckoutPricing,
};
