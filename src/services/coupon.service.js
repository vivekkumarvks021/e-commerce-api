const Coupon = require("../models/coupon.model");

const AppError = require("../utils/appError");

const { getPagination } = require("../utils/pagination");

// Validate Admin
const validateAdmin = (currentUser) => {
  if (!currentUser?.userId) {
    throw new AppError("User identity not found.", 401);
  }

  if (currentUser.userType !== "admin") {
    throw new AppError(
      "You do not have permission to access this resource.",
      403,
    );
  }
};

// Common Active Coupon Filter
const getActiveCouponFilter = (now = new Date()) => ({
  isActive: true,

  startsAt: {
    $lte: now,
  },

  expiresAt: {
    $gt: now,
  },

  $or: [
    {
      usageLimit: null,
    },

    {
      $expr: {
        $lt: ["$usedCount", "$usageLimit"],
      },
    },
  ],
});

// Prepare Editable Coupon Fields
const prepareCouponData = (payload) => ({
  description: payload.description?.trim() ?? "",

  discountType: payload.discountType,

  discountValue: payload.discountValue,

  minOrderAmountInPaise: payload.minOrderAmountInPaise ?? 0,

  maxDiscountInPaise: payload.maxDiscountInPaise ?? null,

  startsAt: new Date(payload.startsAt),

  expiresAt: new Date(payload.expiresAt),

  usageLimit: payload.usageLimit ?? null,

  perUserUsageLimit: payload.perUserUsageLimit ?? 1,
});

// Format Coupon Response
const formatCoupon = (coupon, now = new Date()) => {
  let status;

  if (!coupon.isActive) {
    status = "INACTIVE";
  } else if (now < coupon.startsAt) {
    status = "SCHEDULED";
  } else if (now >= coupon.expiresAt) {
    status = "EXPIRED";
  } else if (
    coupon.usageLimit != null &&
    coupon.usedCount >= coupon.usageLimit
  ) {
    status = "EXHAUSTED";
  } else {
    status = "ACTIVE";
  }

  return {
    couponId: coupon.couponId,

    code: coupon.code,

    description: coupon.description,

    discountType: coupon.discountType,

    discountValue: coupon.discountValue,

    minOrderAmountInPaise: coupon.minOrderAmountInPaise,

    maxDiscountInPaise: coupon.maxDiscountInPaise,

    startsAt: coupon.startsAt,

    expiresAt: coupon.expiresAt,

    usageLimit: coupon.usageLimit,

    perUserUsageLimit: coupon.perUserUsageLimit,

    usedCount: coupon.usedCount,

    remainingUsage:
      coupon.usageLimit == null
        ? null
        : Math.max(0, coupon.usageLimit - coupon.usedCount),

    isActive: coupon.isActive,

    status,

    createdBy: coupon.createdBy,

    updatedBy: coupon.updatedBy,

    createdAt: coupon.createdAt,

    updatedAt: coupon.updatedAt,
  };
};

// Create Coupon
const createCoupon = async (currentUser, payload) => {
  validateAdmin(currentUser);

  const code = payload.code.trim().toUpperCase();

  try {
    const coupon = await Coupon.create({
      ...prepareCouponData(payload),

      code,

      usedCount: 0,

      isActive: payload.isActive ?? true,

      createdBy: currentUser.userId,
    });

    return formatCoupon(coupon);
  } catch (error) {
    if (
      error.code === 11000 &&
      (error.keyPattern?.code || error.keyValue?.code)
    ) {
      throw new AppError("Coupon code already exists.", 409);
    }

    throw error;
  }
};

// Get Coupon Summary - Admin
const getCouponSummary = async (currentUser) => {
  validateAdmin(currentUser);

  const now = new Date();

  const [result] = await Coupon.aggregate([
    {
      $facet: {
        // Calculate Total Coupons And Redemptions
        summary: [
          {
            $group: {
              _id: null,

              totalCoupons: {
                $sum: 1,
              },

              totalRedemptions: {
                $sum: "$usedCount",
              },
            },
          },
        ],

        // Calculate Active Coupons
        activeCoupons: [
          {
            $match: getActiveCouponFilter(now),
          },

          {
            $count: "count",
          },
        ],
      },
    },
  ]);

  return {
    totalCoupons: result?.summary?.[0]?.totalCoupons ?? 0,

    activeCoupons: result?.activeCoupons?.[0]?.count ?? 0,

    totalRedemptions: result?.summary?.[0]?.totalRedemptions ?? 0,
  };
};

// Get All Coupons
const getCoupons = async (currentUser, queryParams) => {
  validateAdmin(currentUser);

  const { page, limit, skip } = getPagination(queryParams, 100);

  const { status = "all", search = "" } = queryParams;

  // Validate Query Parameters
  if (
    typeof status !== "string" ||
    typeof search !== "string" ||
    search.length > 100
  ) {
    throw new AppError("Invalid query parameters.", 400);
  }

  const normalizedStatus = status.toLowerCase();

  const allowedStatuses = [
    "all",
    "active",
    "inactive",
    "scheduled",
    "expired",
    "exhausted",
  ];

  if (!allowedStatuses.includes(normalizedStatus)) {
    throw new AppError("Invalid coupon status.", 400);
  }

  const filter = {};

  const now = new Date();

  // Filter By Coupon Status
  switch (normalizedStatus) {
    case "active":
      Object.assign(filter, getActiveCouponFilter(now));

      break;

    case "inactive":
      filter.isActive = false;

      break;

    case "scheduled":
      filter.isActive = true;

      filter.startsAt = {
        $gt: now,
      };

      break;

    case "expired":
      filter.isActive = true;

      filter.startsAt = {
        $lte: now,
      };

      filter.expiresAt = {
        $lte: now,
      };

      break;

    case "exhausted":
      filter.isActive = true;

      filter.startsAt = {
        $lte: now,
      };

      filter.expiresAt = {
        $gt: now,
      };

      filter.usageLimit = {
        $ne: null,
      };

      filter.$expr = {
        $gte: ["$usedCount", "$usageLimit"],
      };

      break;
  }

  // Search By Code
  const normalizedSearch = search.trim();

  if (normalizedSearch) {
    const escapedSearch = normalizedSearch.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&",
    );

    filter.code = {
      $regex: escapedSearch,

      $options: "i",
    };
  }

  const [coupons, total] = await Promise.all([
    Coupon.find(filter)
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip(skip)
      .limit(limit)
      .lean(),

    Coupon.countDocuments(filter),
  ]);

  return {
    coupons: coupons.map((coupon) => formatCoupon(coupon, now)),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// Get Single Coupon
const getCouponById = async (currentUser, couponId) => {
  validateAdmin(currentUser);

  const coupon = await Coupon.findOne({
    couponId,
  }).lean();

  if (!coupon) {
    throw new AppError("Coupon not found.", 404);
  }

  return formatCoupon(coupon);
};

// Update Coupon
const updateCoupon = async (currentUser, couponId, payload) => {
  validateAdmin(currentUser);

  const coupon = await Coupon.findOne({
    couponId,
  });

  if (!coupon) {
    throw new AppError("Coupon not found.", 404);
  }

  const updateData = {
    ...prepareCouponData(payload),

    updatedBy: currentUser.userId,
  };

  // Prevent Invalid Usage Limit
  if (
    updateData.usageLimit !== null &&
    updateData.usageLimit < coupon.usedCount
  ) {
    throw new AppError(
      `Usage limit cannot be less than current usage (${coupon.usedCount}).`,
      409,
    );
  }

  const currentVersion = coupon.__v;

  const currentUsedCount = coupon.usedCount;

  // Validate Updated Coupon
  coupon.set(updateData);

  await coupon.validate();

  // Update With Concurrency Protection
  const updatedCoupon = await Coupon.findOneAndUpdate(
    {
      couponId,

      __v: currentVersion,

      usedCount: currentUsedCount,
    },

    {
      $set: updateData,

      $inc: {
        __v: 1,
      },
    },

    {
      new: true,

      runValidators: true,
    },
  ).lean();

  if (!updatedCoupon) {
    throw new AppError(
      "Coupon details have changed. Please refresh and try again.",
      409,
    );
  }

  return formatCoupon(updatedCoupon);
};

// Activate Or Deactivate Coupon
const updateCouponStatus = async (currentUser, couponId, payload) => {
  validateAdmin(currentUser);

  const { isActive } = payload;

  const coupon = await Coupon.findOneAndUpdate(
    {
      couponId,

      isActive: {
        $ne: isActive,
      },
    },

    {
      $set: {
        isActive,

        updatedBy: currentUser.userId,
      },

      $inc: {
        __v: 1,
      },
    },

    {
      new: true,

      runValidators: true,
    },
  ).lean();

  if (coupon) {
    return {
      alreadyUpdated: false,

      coupon: formatCoupon(coupon),
    };
  }

  const existingCoupon = await Coupon.findOne({
    couponId,
  }).lean();

  if (!existingCoupon) {
    throw new AppError("Coupon not found.", 404);
  }

  if (existingCoupon.isActive !== isActive) {
    throw new AppError("Coupon status has changed. Please try again.", 409);
  }

  return {
    alreadyUpdated: true,

    coupon: formatCoupon(existingCoupon),
  };
};

module.exports = {
  createCoupon,

  getCouponSummary,

  getCoupons,

  getCouponById,

  updateCoupon,

  updateCouponStatus,
};
