const express = require("express");

const { allowedUsers } = require("../middlewares/allowedUsers.middleware");

const {
  getMyWishlist,
  addToWishlist,
  removeFromWishlist,
} = require("../controllers/wishlist.controller");

const wishlistRouter = express.Router();

// Authentication & Authorization
wishlistRouter.use(allowedUsers("admin", "user"));

// Get My Wishlist
wishlistRouter.get("/me", getMyWishlist);

// Add Product
wishlistRouter.put("/:productId", addToWishlist);

// Remove Product
wishlistRouter.delete("/:productId", removeFromWishlist);

module.exports = {
  wishlistRouter,
};
