const Yup = require("yup");

// Validate Coupon Request
const validateCouponSchema = Yup.object()
  .shape({
    couponCode: Yup.string()
      .required("Coupon code is required.")
      .max(50)
      .test(
        "valid-coupon-code",
        "Invalid coupon code.",
        (value) =>
          typeof value === "string" &&
          /^[A-Za-z0-9_-]{3,30}$/.test(value.trim()),
      ),
  })
  .noUnknown(true)
  .required()
  .strict();

module.exports = {
  validateCouponSchema,
};
