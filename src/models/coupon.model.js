const mongoose = require("mongoose");

const { randomUUID } = require("node:crypto");

const { DISCOUNT_TYPES } = require("../constants/coupon.constants");

const couponSchema = new mongoose.Schema(
  {
    couponId: {
      type: String,
      required: true,
      unique: true,
      default: () => `CPN-${randomUUID()}`,
    },

    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      immutable: true,
      minlength: 3,
      maxlength: 30,
      match: /^[A-Z0-9_-]+$/,
    },

    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 250,
    },

    discountType: {
      type: String,
      required: true,
      enum: Object.values(DISCOUNT_TYPES),
    },

    discountValue: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    minOrderAmountInPaise: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },

    maxDiscountInPaise: {
      type: Number,
      default: null,
      min: 1,
      validate: {
        validator: (value) => value === null || Number.isSafeInteger(value),
        message: "Invalid maximum discount.",
      },
    },

    startsAt: {
      type: Date,
      required: true,
      default: Date.now,
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    usageLimit: {
      type: Number,
      default: null,
      min: 1,
      validate: {
        validator: (value) => value === null || Number.isSafeInteger(value),
        message: "Invalid coupon usage limit.",
      },
    },

    perUserUsageLimit: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
      validate: Number.isSafeInteger,
    },

    usedCount: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    createdBy: {
      type: String,
      required: true,
    },

    updatedBy: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Cross-Field Coupon Validation
couponSchema.pre("validate", function () {
  // Percentage Discount Cannot Exceed 100%
  if (
    this.discountType === DISCOUNT_TYPES.PERCENTAGE &&
    this.discountValue > 100
  ) {
    this.invalidate("discountValue", "Percentage discount cannot exceed 100%.");
  }

  // Maximum Discount Applies To Percentage Coupons
  if (
    this.discountType === DISCOUNT_TYPES.FIXED &&
    this.maxDiscountInPaise !== null &&
    this.maxDiscountInPaise !== undefined
  ) {
    this.invalidate(
      "maxDiscountInPaise",
      "Maximum discount is only applicable to percentage coupons.",
    );
  }

  // Validate Coupon Validity
  if (this.startsAt && this.expiresAt && this.expiresAt <= this.startsAt) {
    this.invalidate("expiresAt", "Expiry date must be after the start date.");
  }

  // Prevent Reducing Usage Limit Below Consumed Usage
  if (
    this.usageLimit !== null &&
    this.usageLimit !== undefined &&
    this.usageLimit < this.usedCount
  ) {
    this.invalidate(
      "usageLimit",
      "Usage limit cannot be less than used count.",
    );
  }
});

// Admin Coupon Listing
couponSchema.index({
  isActive: 1,
  createdAt: -1,
});

module.exports = mongoose.model("Coupon", couponSchema);
