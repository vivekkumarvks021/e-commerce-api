const Coupon = require("../models/coupon.model");

const Cart = require("../models/cart.model");

const Product = require("../models/product.model");

const Order = require("../models/order.model");

const AppError = require("../utils/appError");

const { DISCOUNT_TYPES } = require("../constants/coupon.constants");

const {
  buildCheckoutItems,
  calculateCheckoutPricing,
} = require("../utils/checkoutPricing");

// Normalize Coupon Code
const normalizeCouponCode = (couponCode) => {
  if (typeof couponCode !== "string") {
    throw new AppError("Invalid coupon code.", 400);
  }

  const code = couponCode.trim().toUpperCase();

  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) {
    throw new AppError("Invalid coupon code.", 400);
  }

  return code;
};

// Calculate Coupon Discount
const calculateCouponDiscount = (coupon, subtotalInPaise) => {
  if (!Number.isSafeInteger(subtotalInPaise) || subtotalInPaise < 0) {
    throw new AppError("Invalid cart subtotal.", 409);
  }

  if (!Number.isSafeInteger(coupon.discountValue) || coupon.discountValue < 1) {
    throw new AppError("Invalid coupon configuration.", 409);
  }

  let discountInPaise = 0;

  // Percentage Discount
  if (coupon.discountType === DISCOUNT_TYPES.PERCENTAGE) {
    if (coupon.discountValue > 100) {
      throw new AppError("Invalid coupon configuration.", 409);
    }

    discountInPaise = Number(
      (BigInt(subtotalInPaise) * BigInt(coupon.discountValue)) / 100n,
    );

    // Apply Maximum Discount Limit
    if (coupon.maxDiscountInPaise != null) {
      discountInPaise = Math.min(discountInPaise, coupon.maxDiscountInPaise);
    }
  }

  // Fixed Discount
  else if (coupon.discountType === DISCOUNT_TYPES.FIXED) {
    discountInPaise = coupon.discountValue;
  }

  // Invalid Discount Type
  else {
    throw new AppError("Invalid coupon configuration.", 409);
  }

  // Discount Cannot Exceed Subtotal
  discountInPaise = Math.min(discountInPaise, subtotalInPaise);

  if (!Number.isSafeInteger(discountInPaise) || discountInPaise <= 0) {
    throw new AppError("Coupon is not applicable to this order amount.", 409, {
      code: "COUPON_NOT_APPLICABLE",
    });
  }

  return discountInPaise;
};

// Get Eligible Coupon
const getEligibleCoupon = async ({
  userId,
  couponCode,
  subtotalInPaise,
  session,
}) => {
  if (!userId) {
    throw new AppError("User identity not found.", 401);
  }

  if (!Number.isSafeInteger(subtotalInPaise) || subtotalInPaise < 0) {
    throw new AppError("Invalid cart subtotal.", 409);
  }

  const code = normalizeCouponCode(couponCode);

  const query = Coupon.findOne({
    code,
  });

  // Support Order Placement Transaction
  if (session) {
    query.session(session);
  }

  const coupon = await query.lean();

  // Check Coupon Existence
  if (!coupon) {
    throw new AppError("Invalid coupon code.", 404, {
      code: "COUPON_NOT_FOUND",
    });
  }

  // Check Active Status
  if (!coupon.isActive) {
    throw new AppError("This coupon is no longer active.", 409, {
      code: "COUPON_INACTIVE",
    });
  }

  const now = new Date();

  // Check Start Date
  if (now < coupon.startsAt) {
    throw new AppError("This coupon is not available yet.", 409, {
      code: "COUPON_NOT_STARTED",
    });
  }

  // Check Expiry Date
  if (now >= coupon.expiresAt) {
    throw new AppError("This coupon has expired.", 409, {
      code: "COUPON_EXPIRED",
    });
  }

  // Check Minimum Order Amount
  if (subtotalInPaise < coupon.minOrderAmountInPaise) {
    const requiredAmountInPaise =
      coupon.minOrderAmountInPaise - subtotalInPaise;

    throw new AppError(
      `Minimum order amount of ₹${(coupon.minOrderAmountInPaise / 100).toFixed(
        2,
      )} is required.`,
      409,
      {
        code: "COUPON_MINIMUM_ORDER_AMOUNT",

        minOrderAmountInPaise: coupon.minOrderAmountInPaise,

        subtotalInPaise,

        requiredAmountInPaise,
      },
    );
  }

  // Check Total Usage Limit
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    throw new AppError("This coupon has reached its usage limit.", 409, {
      code: "COUPON_USAGE_LIMIT_REACHED",
    });
  }

  // Check Customer Usage Limit
  const usageQuery = Order.countDocuments({
    userId,

    "coupon.couponId": coupon.couponId,

    status: {
      $ne: "CANCELLED",
    },
  }).setOptions({
    strictQuery: false,
  });

  if (session) {
    usageQuery.session(session);
  }

  const userUsageCount = await usageQuery;

  if (userUsageCount >= coupon.perUserUsageLimit) {
    throw new AppError(
      "You have already reached the usage limit for this coupon.",
      409,
      {
        code: "COUPON_USER_LIMIT_REACHED",
      },
    );
  }

  // Calculate Coupon Discount
  const discountInPaise = calculateCouponDiscount(coupon, subtotalInPaise);

  // Prepare Coupon Snapshot
  return {
    couponId: coupon.couponId,

    code: coupon.code,

    description: coupon.description,

    discountType: coupon.discountType,

    discountValue: coupon.discountValue,

    discountInPaise,
  };
};

// Validate Coupon Against Current Customer Cart
const validateCartCoupon = async (userId, payload) => {
  if (!userId) {
    throw new AppError("User identity not found.", 401);
  }

  const couponCode = normalizeCouponCode(payload.couponCode);

  // Fetch Current Cart
  const cart = await Cart.findOne({
    userId,
  }).lean();

  if (!cart || !cart.products.length) {
    throw new AppError("Your cart is empty.", 409);
  }

  // Fetch Latest Products
  const productIds = cart.products.map((item) => item.productId);

  const products = await Product.find({
    productId: {
      $in: productIds,
    },
  })
    .select(
      "productId title price mrp productImage stockQuantity isActive -_id",
    )
    .lean();

  // Prepare Current Cart Items
  const items = buildCheckoutItems(cart.products, products);

  // Calculate Pricing Before Coupon
  const basePricing = calculateCheckoutPricing(items);

  // Validate Coupon Eligibility
  const coupon = await getEligibleCoupon({
    userId,

    couponCode,

    subtotalInPaise: basePricing.subtotalInPaise,
  });

  // Calculate Final Pricing With Coupon
  const pricing = calculateCheckoutPricing(items, {
    couponDiscountInPaise: coupon.discountInPaise,

    deliveryChargeInPaise: 0,
  });

  return {
    coupon,

    pricing,
  };
};

module.exports = {
  normalizeCouponCode,
  calculateCouponDiscount,
  getEligibleCoupon,
  validateCartCoupon,
};
