const wishlistService = require("../services/wishlist.service");

// Get Current User Wishlist
const getMyWishlist = async (req, res) => {
  const wishlist = await wishlistService.getMyWishlist(req.user.userId);

  return res.json({
    success: true,
    wishlist,
  });
};

// Add Product To Wishlist
const addToWishlist = async (req, res) => {
  const { productId } = req.params;

  const result = await wishlistService.addToWishlist(
    req.user.userId,
    productId,
  );

  return res.status(result.alreadySaved ? 200 : 201).json({
    success: true,

    message: result.alreadySaved
      ? "Product is already in your wishlist."
      : "Product added to wishlist.",

    ...result,
  });
};

// Remove Product From Wishlist
const removeFromWishlist = async (req, res) => {
  const { productId } = req.params;

  const result = await wishlistService.removeFromWishlist(
    req.user.userId,
    productId,
  );

  return res.json({
    success: true,

    message: result.removed
      ? "Product removed from wishlist."
      : "Product is not in your wishlist.",

    ...result,
  });
};

module.exports = {
  getMyWishlist,
  addToWishlist,
  removeFromWishlist,
};
