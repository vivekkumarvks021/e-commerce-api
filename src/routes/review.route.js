const express = require("express");

const { allowedUsers } = require("../middlewares/allowedUsers.middleware");

const { validate } = require("../middlewares/validation.middleware");

const { reviewSchema } = require("../validators/review.validator");

const {
  getProductReviews,
  getMyReview,
  saveReview,
  deleteMyReview,
} = require("../controllers/review.controller");

const reviewRouter = express.Router();

// Authentication & Authorization
reviewRouter.use(allowedUsers("admin", "user"));

// Get All Product Reviews
reviewRouter.get("/:productId", getProductReviews);

// Get My Review & Review Eligibility
reviewRouter.get("/:productId/me", getMyReview);

// Create Or Update Review
reviewRouter.put("/:productId/me", validate(reviewSchema), saveReview);

// Delete My Review
reviewRouter.delete("/:productId/me", deleteMyReview);

module.exports = {
  reviewRouter,
};
