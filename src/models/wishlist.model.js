const mongoose = require("mongoose");

const wishlistSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
    },

    productId: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

// Prevent Duplicate Wishlist Products
wishlistSchema.index(
  {
    userId: 1,
    productId: 1,
  },
  {
    unique: true,
  },
);

// Efficient Wishlist Listing
wishlistSchema.index({
  userId: 1,
  createdAt: -1,
  _id: -1,
});

module.exports = mongoose.model("Wishlist", wishlistSchema);
