const Coupon = require("../models/coupon.model");

const AppError = require("../utils/appError");

// Validate Active Transaction
const validateTransaction = (session) => {
  if (!session?.inTransaction()) {
    throw new AppError("Coupon operation requires an active transaction.", 500);
  }
};

// Redeem Coupon Within Order Transaction
const redeemCoupon = async (coupon, session) => {
  if (!coupon) {
    return;
  }

  validateTransaction(session);

  const now = new Date();

  // Atomically Increase Coupon Usage
  const result = await Coupon.updateOne(
    {
      couponId: coupon.couponId,

      code: coupon.code,

      isActive: true,

      startsAt: {
        $lte: now,
      },

      expiresAt: {
        $gt: now,
      },

      usedCount: {
        $gte: 0,
        $lt: Number.MAX_SAFE_INTEGER,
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
    },

    {
      $inc: {
        usedCount: 1,

        __v: 1,
      },
    },

    {
      session,
    },
  );

  if (!result.modifiedCount) {
    throw new AppError(
      "Coupon is no longer available. Please review your order.",
      409,
      {
        code: "COUPON_REDEMPTION_FAILED",
      },
    );
  }
};

// Restore Coupon Usage Within Cancellation Transaction
const restoreCouponUsage = async (coupon, session) => {
  // Order Without Coupon
  if (!coupon) {
    return;
  }

  validateTransaction(session);

  if (!coupon.couponId) {
    throw new AppError("Invalid order coupon snapshot.", 500);
  }

  // Atomically Decrease Coupon Usage
  const result = await Coupon.updateOne(
    {
      couponId: coupon.couponId,

      // Prevent Negative Usage
      usedCount: {
        $gte: 1,
        $lte: Number.MAX_SAFE_INTEGER,
      },
    },

    {
      $inc: {
        usedCount: -1,

        __v: 1,
      },
    },

    {
      session,
    },
  );

  // Handle Inconsistent Coupon Usage
  if (!result.modifiedCount) {
    throw new AppError("Unable to restore coupon usage.", 409, {
      code: "COUPON_RESTORATION_FAILED",

      couponId: coupon.couponId,
    });
  }
};

module.exports = {
  redeemCoupon,
  restoreCouponUsage,
};
