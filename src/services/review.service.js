const Review = require("../models/review.model");

const Product = require("../models/product.model");

const Order = require("../models/order.model");

const AppError = require("../utils/appError");

const { getPagination } = require("../utils/pagination");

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

// Validate Active Product
const validateProduct = async (productId) => {
  validateProductId(productId);

  const product = await Product.exists({
    productId,

    isActive: {
      $ne: false,
    },
  });

  if (!product) {
    throw new AppError("Product not found.", 404);
  }
};

// Verify Delivered Purchase
const hasDeliveredPurchase = async (userId, productId) => {
  const order = await Order.exists({
    userId,

    status: "DELIVERED",

    "items.productId": productId,
  });

  return !!order;
};

// Prepare Public Reviewer Name
const getReviewerName = (name) => {
  const parts = String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!parts.length) {
    return "Customer";
  }

  if (parts.length === 1) {
    return parts[0];
  }

  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
};

// Format Public Review
const formatReview = (review) => ({
  reviewId: review.reviewId,

  productId: review.productId,

  reviewerName: review.reviewerName,

  rating: review.rating,

  comment: review.comment,

  verifiedPurchase: true,

  createdAt: review.createdAt,

  updatedAt: review.updatedAt,
});

// Get Product Reviews
const getProductReviews = async (productId, queryParams) => {
  await validateProduct(productId);

  const { page, limit, skip } = getPagination(queryParams, 50);

  const [reviews, ratingResult] = await Promise.all([
    // Paginated Reviews
    Review.find({
      productId,
    })
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip(skip)
      .limit(limit)
      .lean(),

    // Rating Distribution
    Review.aggregate([
      {
        $match: {
          productId,
        },
      },
      {
        $group: {
          _id: "$rating",

          count: {
            $sum: 1,
          },
        },
      },
    ]),
  ]);

  // Calculate Total Ratings
  const totalRatings = ratingResult.reduce(
    (total, item) => total + item.count,
    0,
  );

  // Calculate Weighted Rating Total
  const ratingTotal = ratingResult.reduce(
    (total, item) => total + item._id * item.count,
    0,
  );

  // Calculate Average Rating
  const averageRating = totalRatings
    ? Math.round((ratingTotal / totalRatings) * 10) / 10
    : 0;

  // Prepare Rating Distribution
  const ratingMap = new Map(ratingResult.map((item) => [item._id, item.count]));

  const ratingDistribution = [5, 4, 3, 2, 1].map((rating) => {
    const count = ratingMap.get(rating) ?? 0;

    return {
      rating,

      count,

      percentage: totalRatings ? Math.round((count / totalRatings) * 100) : 0,
    };
  });

  return {
    summary: {
      averageRating,

      totalRatings,

      ratingDistribution,
    },

    reviews: reviews.map(formatReview),

    pagination: {
      page,
      limit,
      total: totalRatings,
      totalPages: Math.ceil(totalRatings / limit),
    },
  };
};

// Get Current User Review And Eligibility
const getMyReview = async (userId, productId) => {
  validateUserId(userId);

  await validateProduct(productId);

  const [review, verifiedPurchase] = await Promise.all([
    Review.findOne({
      userId,
      productId,
    }).lean(),

    hasDeliveredPurchase(userId, productId),
  ]);

  return {
    canReview: verifiedPurchase,

    review: review ? formatReview(review) : null,
  };
};

// Create Or Update Product Review
const saveReview = async (currentUser, productId, payload) => {
  const userId = currentUser?.userId;

  validateUserId(userId);

  await validateProduct(productId);

  const verifiedPurchase = await hasDeliveredPurchase(userId, productId);

  // Only Delivered Customers Can Review
  if (!verifiedPurchase) {
    throw new AppError(
      "You can review this product only after receiving your order.",
      403,
    );
  }

  const { rating, comment = "" } = payload;

  const filter = {
    userId,
    productId,
  };

  const updateData = {
    rating,

    comment: comment.trim(),

    reviewerName: getReviewerName(currentUser.name),
  };

  let review;

  try {
    // Create Or Update Existing Review
    review = await Review.findOneAndUpdate(
      filter,

      {
        $set: updateData,

        $setOnInsert: {
          userId,
          productId,
        },
      },

      {
        upsert: true,

        new: true,

        runValidators: true,

        setDefaultsOnInsert: true,
      },
    ).lean();
  } catch (error) {
    // Handle Concurrent Duplicate Review Creation
    if (error.code !== 11000) {
      throw error;
    }

    review = await Review.findOneAndUpdate(
      filter,

      {
        $set: updateData,
      },

      {
        new: true,

        runValidators: true,
      },
    ).lean();

    if (!review) {
      throw error;
    }
  }

  return formatReview(review);
};

// Delete Current User Review
const deleteMyReview = async (userId, productId) => {
  validateUserId(userId);

  validateProductId(productId);

  const result = await Review.deleteOne({
    userId,

    productId,
  });

  return {
    deleted: result.deletedCount > 0,
  };
};

module.exports = {
  getProductReviews,
  getMyReview,
  saveReview,
  deleteMyReview,
};
