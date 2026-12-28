const { randomUUID } = require("node:crypto");

const Cart = require("../models/cart.model");

const Product = require("../models/product.model");

const AppError = require("../utils/appError");

const { formatProductPricing } = require("../utils/productPricing");

// Validate User Identity
const validateUserId = (userId) => {
  if (!userId) {
    throw new AppError("User identity not found.", 401);
  }
};

// Check Product Availability
const isProductAvailable = (product) => {
  return !!product && product.isActive !== false;
};

// Get Available Stock
const getAvailableStock = (product) => {
  if (!isProductAvailable(product)) {
    return 0;
  }

  const stockQuantity = product.stockQuantity;

  if (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0) {
    return 0;
  }

  return stockQuantity;
};

// Fetch Product Details
const getProductMap = async (productIds) => {
  if (!productIds.length) {
    return new Map();
  }

  const products = await Product.find({
    productId: {
      $in: productIds,
    },
  })
    .select(
      "productId title price mrp description category productImage stockQuantity isActive -_id",
    )
    .lean();

  // Normalize Product Pricing
  return new Map(
    products.map((product) => [
      product.productId,

      formatProductPricing(product),
    ]),
  );
};

// Format Stock Conflict
const formatStockConflict = (product, requestedQuantity) => {
  return {
    productId: product.productId,

    title: product.title,

    requestedQuantity,

    availableQuantity: getAvailableStock(product),
  };
};

// Format Cart Response
const formatCart = (cart, productMap) => {
  const items = [];

  const unavailableProductIds = [];

  const stockConflicts = [];

  for (const item of cart.products) {
    const product = productMap.get(item.productId);

    // Permanently Deleted Product
    if (!product) {
      unavailableProductIds.push(item.productId);

      continue;
    }

    const quantity = Number(item.quantity);

    const availableQuantity = getAvailableStock(product);

    // Inactive Product
    if (!isProductAvailable(product)) {
      unavailableProductIds.push(item.productId);
    }

    // Check Current Stock Availability
    if (quantity > availableQuantity) {
      stockConflicts.push(formatStockConflict(product, quantity));
    }

    // Preserve Existing Cart Item
    items.push({
      product,

      quantity,
    });
  }

  return {
    cartId: cart.cartId,

    items,

    unavailableProductIds,

    stockConflicts,
  };
};

// Get Current User Cart
const getMyCart = async (userId) => {
  validateUserId(userId);

  const cart = await Cart.findOne({
    userId,
  }).lean();

  // Empty Cart
  if (!cart) {
    return {
      cartId: null,

      items: [],

      unavailableProductIds: [],

      stockConflicts: [],
    };
  }

  const productIds = cart.products.map((item) => item.productId);

  const productMap = await getProductMap(productIds);

  return formatCart(cart, productMap);
};

// Validate Requested Cart Products
const validateCartProducts = (products, productMap, existingCart) => {
  // Existing Product Quantities
  const existingQuantityMap = new Map(
    (existingCart?.products ?? []).map((item) => [
      item.productId,

      Number(item.quantity),
    ]),
  );

  const unavailableProductIds = [];

  const stockConflicts = [];

  for (const item of products) {
    const { productId, quantity } = item;

    const product = productMap.get(productId);

    const existingQuantity = existingQuantityMap.get(productId) ?? 0;

    // Allow Existing Quantity Or Reduction
    if (quantity <= existingQuantity) {
      continue;
    }

    // Prevent Adding Unavailable Products
    if (!isProductAvailable(product)) {
      unavailableProductIds.push(productId);

      continue;
    }

    // Validate Increased Quantity Against Stock
    const availableQuantity = getAvailableStock(product);

    if (quantity > availableQuantity) {
      stockConflicts.push(formatStockConflict(product, quantity));
    }
  }

  // Handle Unavailable Products & Stock Conflicts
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

// Create Or Update Current User Cart
const saveMyCart = async (userId, payload) => {
  validateUserId(userId);

  const { products } = payload;

  // Fetch Existing Cart
  const existingCart = await Cart.findOne({
    userId,
  })
    .select("products -_id")
    .lean();

  // Fetch Requested Products
  const productIds = products.map((item) => item.productId);

  const productMap = await getProductMap(productIds);

  // Validate Product Availability & Quantity
  validateCartProducts(products, productMap, existingCart);

  // Create Or Update Cart
  const cart = await Cart.findOneAndUpdate(
    {
      userId,
    },
    {
      $set: {
        products: products.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),

        date: new Date(),
      },

      $setOnInsert: {
        cartId: `CART-${randomUUID()}`,
        userId,
      },
    },
    {
      upsert: true,
      new: true,
      runValidators: true,
    },
  ).lean();

  return formatCart(cart, productMap);
};

module.exports = {
  getMyCart,
  saveMyCart,
};
