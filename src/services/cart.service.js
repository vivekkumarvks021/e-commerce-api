const { randomUUID } = require("node:crypto");

const Cart = require("../models/cart.model");

const Product = require("../models/product.model");

const AppError = require("../utils/appError");

// Validate User Identity
const validateUserId = (userId) => {
  if (!userId) {
    throw new AppError("User identity not found.", 401);
  }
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
    .select("productId title price description category productImage -_id")
    .lean();

  return new Map(products.map((product) => [product.productId, product]));
};

// Format Cart Response
const formatCart = (cart, productMap) => {
  const items = [];

  const unavailableProductIds = [];

  for (const item of cart.products) {
    const product = productMap.get(item.productId);

    if (!product) {
      unavailableProductIds.push(item.productId);

      continue;
    }

    items.push({
      product,
      quantity: Number(item.quantity),
    });
  }

  return {
    cartId: cart.cartId,
    items,
    unavailableProductIds,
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
    };
  }

  const productIds = cart.products.map((item) => item.productId);

  const productMap = await getProductMap(productIds);

  return formatCart(cart, productMap);
};

// Create Or Update Current User Cart
const saveMyCart = async (userId, payload) => {
  validateUserId(userId);

  const { products } = payload;

  const productIds = products.map((item) => item.productId);

  const productMap = await getProductMap(productIds);

  // Validate Product Existence
  const unavailableProductIds = productIds.filter(
    (productId) => !productMap.has(productId),
  );

  if (unavailableProductIds.length > 0) {
    throw new AppError("One or more products are unavailable.", 409, {
      unavailableProductIds,
    });
  }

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
