const reviewService = require("../services/review.service");

// Get Product Reviews
const getProductReviews = async (req, res) => {
  const { productId } = req.params;

  const result = await reviewService.getProductReviews(productId, req.query);

  return res.json({
    success: true,

    ...result,
  });
};

// Get Current User Review
const getMyReview = async (req, res) => {
  const { productId } = req.params;

  const result = await reviewService.getMyReview(req.user.userId, productId);

  return res.json({
    success: true,

    ...result,
  });
};

// Create Or Update Review
const saveReview = async (req, res) => {
  const { productId } = req.params;

  const review = await reviewService.saveReview(req.user, productId, req.body);

  return res.json({
    success: true,

    message: "Review saved successfully.",

    review,
  });
};

// Delete Current User Review
const deleteMyReview = async (req, res) => {
  const { productId } = req.params;

  const result = await reviewService.deleteMyReview(req.user.userId, productId);

  return res.json({
    success: true,

    message: result.deleted
      ? "Review deleted successfully."
      : "Review does not exist.",

    deleted: result.deleted,
  });
};

module.exports = {
  getProductReviews,
  getMyReview,
  saveReview,
  deleteMyReview,
};
