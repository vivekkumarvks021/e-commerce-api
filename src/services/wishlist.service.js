const Wishlist = require("../models/wishlist.model");

const Product = require("../models/product.model");

const AppError = require("../utils/appError");

// Validate User Identity
const validateUserId = (userId) => {
  if (!userId) {
    throw new AppError("User identity not found.", 401);
  }
};

// Validate Product Identity
const validateProductId = (productId) => {
  if (
    typeof productId !== "string" ||
    !productId.trim() ||
    productId.length > 128
  ) {
    throw new AppError("Invalid product ID.", 400);
  }
};

// Get Current User Wishlist
const getMyWishlist = async (userId) => {
  validateUserId(userId);

  const wishlistItems = await Wishlist.find({
    userId,
  })
    .select("productId createdAt -_id")
    .sort({
      createdAt: -1,
      _id: -1,
    })
    .lean();

  // Return Empty Wishlist
  if (!wishlistItems.length) {
    return {
      items: [],
      totalItems: 0,
    };
  }

  const productIds = wishlistItems.map((item) => item.productId);

  // Fetch Latest Active Product Details
  const products = await Product.find({
    productId: {
      $in: productIds,
    },

    isActive: {
      $ne: false,
    },
  })
    .select(
      "productId title price description category productImage stockQuantity isActive -_id",
    )
    .lean();

  const productMap = new Map(
    products.map((product) => [
      product.productId,
      {
        ...product,
        stockQuantity: product.stockQuantity ?? 0,
        isActive: product.isActive !== false,
      },
    ]),
  );

  // Format Wishlist Items
  const items = wishlistItems.map((item) => {
    const product = productMap.get(item.productId) ?? null;

    return {
      productId: item.productId,

      product,

      addedAt: item.createdAt,

      isUnavailable: !product,
    };
  });

  return {
    items,

    totalItems: items.length,
  };
};

// Add Product To Wishlist
const addToWishlist = async (userId, productId) => {
  validateUserId(userId);
  validateProductId(productId);

  const filter = {
    userId,
    productId,
  };

  // Check Existing Wishlist Item
  const existingItem = await Wishlist.exists(filter);

  if (existingItem) {
    return {
      productId,

      isWishlisted: true,

      alreadySaved: true,
    };
  }

  // Validate Active Product
  const product = await Product.exists({
    productId,

    isActive: {
      $ne: false,
    },
  });

  if (!product) {
    throw new AppError("Product is not available.", 404);
  }

  // Add Product Without Creating Duplicates
  try {
    const result = await Wishlist.updateOne(
      filter,

      {
        $setOnInsert: {
          userId,
          productId,
        },
      },

      {
        upsert: true,
        runValidators: true,
      },
    );

    return {
      productId,

      isWishlisted: true,

      alreadySaved: result.upsertedCount === 0,
    };
  } catch (error) {
    // Handle Concurrent Duplicate Requests
    if (error.code === 11000) {
      const existingItem = await Wishlist.exists(filter);

      if (existingItem) {
        return {
          productId,

          isWishlisted: true,

          alreadySaved: true,
        };
      }
    }

    throw error;
  }
};

// Remove Product From Wishlist
const removeFromWishlist = async (userId, productId) => {
  validateUserId(userId);
  validateProductId(productId);

  const result = await Wishlist.deleteOne({
    userId,
    productId,
  });

  return {
    productId,

    isWishlisted: false,

    removed: result.deletedCount > 0,
  };
};

module.exports = {
  getMyWishlist,
  addToWishlist,
  removeFromWishlist,
};
