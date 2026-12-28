const mongoose = require("mongoose");

const { randomUUID } = require("node:crypto");

const reviewSchema = new mongoose.Schema(
  {
    reviewId: {
      type: String,
      required: true,
      unique: true,
      default: () => `REV-${randomUUID()}`,
    },

    userId: {
      type: String,
      required: true,
    },

    productId: {
      type: String,
      required: true,
    },

    reviewerName: {
      type: String,
      required: true,
      trim: true,
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: "Rating must be an integer.",
      },
    },

    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
  },
  {
    timestamps: true,
  },
);

// Prevent Multiple Reviews For Same Product
reviewSchema.index(
  {
    userId: 1,
    productId: 1,
  },
  {
    unique: true,
  },
);

// Efficient Product Review Listing
reviewSchema.index({
  productId: 1,
  createdAt: -1,
  _id: -1,
});

module.exports = mongoose.model("Review", reviewSchema);
