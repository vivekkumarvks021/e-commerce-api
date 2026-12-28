const Yup = require("yup");

const { DISCOUNT_TYPES } = require("../constants/coupon.constants");

const MAX_AMOUNT = Number.MAX_SAFE_INTEGER;

// Integer Validation
const integerField = (min = 0) =>
  Yup.number().integer().min(min).max(MAX_AMOUNT);

// Date Validation
const dateField = () =>
  Yup.string()
    .required()
    .test("valid-date", "Invalid date. Provide a valid ISO date.", (value) => {
      if (
        !value ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)
      ) {
        return false;
      }

      const date = new Date(value);

      if (Number.isNaN(date.getTime())) {
        return false;
      }

      const normalizedValue = value.includes(".")
        ? value
        : value.replace("Z", ".000Z");

      return date.toISOString() === normalizedValue;
    });

// Common Coupon Fields
const couponFields = {
  description: Yup.string().trim().max(250).optional(),

  discountType: Yup.string()
    .oneOf(Object.values(DISCOUNT_TYPES), "Invalid discount type.")
    .required(),

  discountValue: integerField(1).required(),

  minOrderAmountInPaise: integerField().optional(),

  maxDiscountInPaise: integerField(1).nullable().optional(),

  startsAt: dateField(),

  expiresAt: dateField(),

  usageLimit: integerField(1).nullable().optional(),

  perUserUsageLimit: integerField(1).optional(),
};

// Common Business Rules
const applyCouponRules = (schema) =>
  schema
    .test(
      "percentage-limit",
      "Percentage discount cannot exceed 100.",
      (value) => {
        if (!value) return true;

        if (value.discountType === DISCOUNT_TYPES.PERCENTAGE) {
          return value.discountValue <= 100;
        }

        return true;
      },
    )
    .test(
      "maximum-discount",
      "Maximum discount is only applicable to percentage coupons.",
      (value) => {
        if (!value) return true;

        if (value.discountType === DISCOUNT_TYPES.FIXED) {
          return value.maxDiscountInPaise == null;
        }

        return true;
      },
    )
    .test(
      "valid-date-range",
      "Expiry date must be after the start date.",
      (value) => {
        if (!value?.startsAt || !value?.expiresAt) {
          return true;
        }

        const startsAt = Date.parse(value.startsAt);
        const expiresAt = Date.parse(value.expiresAt);

        if (!Number.isFinite(startsAt) || !Number.isFinite(expiresAt)) {
          return true;
        }

        return expiresAt > startsAt;
      },
    )
    .test(
      "valid-usage-limit",
      "Per-user usage limit cannot exceed total usage limit.",
      (value) => {
        if (!value || value.usageLimit == null) {
          return true;
        }

        return (value.perUserUsageLimit ?? 1) <= value.usageLimit;
      },
    )
    .noUnknown(true)
    .required()
    .strict();

// Create Coupon
const createCouponSchema = applyCouponRules(
  Yup.object().shape({
    ...couponFields,

    code: Yup.string()
      .min(3)
      .max(30)
      .matches(/^[A-Za-z0-9_-]+$/, "Invalid coupon code.")
      .required(),

    isActive: Yup.boolean().optional(),
  }),
);

// Update Coupon
const updateCouponSchema = applyCouponRules(Yup.object().shape(couponFields));

// Update Coupon Status
const updateCouponStatusSchema = Yup.object()
  .shape({
    isActive: Yup.boolean().required(),
  })
  .noUnknown(true)
  .required()
  .strict();

module.exports = {
  createCouponSchema,
  updateCouponSchema,
  updateCouponStatusSchema,
};
