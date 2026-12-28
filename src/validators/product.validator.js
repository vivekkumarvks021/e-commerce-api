const Yup = require("yup");

const {
  STOCK_ADJUSTMENT_REASONS,
} = require("../constants/inventory.constants");

const {
  isValidProductPrice,
  parseProductAmountInPaise,
} = require("../utils/productPricing");

// Common Money Validation
const moneySchema = (message) =>
  Yup.string()
    .trim()
    .max(20)
    .matches(/^\d+(\.\d{1,2})?$/, message)
    .test(
      "valid-money",
      message,
      (value) => value === undefined || isValidProductPrice(value),
    );

// Product Details Validation
const productSchema = Yup.object()
  .shape({
    title: Yup.string().trim().min(3).required(),

    mrp: moneySchema("Enter a valid MRP.").optional(),

    price: moneySchema("Enter a valid selling price.").required(),

    description: Yup.string().trim().required(),

    category: Yup.string().trim().required(),
  })
  .test(
    "validate-product-pricing",

    "Selling price cannot exceed MRP.",

    function (product) {
      if (!product || product.mrp === undefined) {
        return true;
      }

      const priceInPaise = parseProductAmountInPaise(product.price);

      const mrpInPaise = parseProductAmountInPaise(product.mrp);

      // Individual Field Validation Handles Invalid Values
      if (priceInPaise === null || mrpInPaise === null) {
        return true;
      }

      if (priceInPaise > mrpInPaise) {
        return this.createError({
          path: "price",

          message: "Selling price cannot exceed MRP.",
        });
      }

      return true;
    },
  );

// Create Product Validation
const createProductSchema = productSchema.shape({
  stockQuantity: Yup.number()
    .integer()
    .min(0)
    .max(Number.MAX_SAFE_INTEGER)
    .default(0)
    .required(),
});

// Stock Adjustment Validation
const updateStockSchema = Yup.object()
  .shape({
    adjustmentRequestId: Yup.string().uuid().required(),

    adjustment: Yup.number()
      .integer()
      .min(-Number.MAX_SAFE_INTEGER)
      .max(Number.MAX_SAFE_INTEGER)
      .notOneOf([0], "Adjustment cannot be zero.")
      .required(),

    reason: Yup.string()
      .oneOf(
        Object.values(STOCK_ADJUSTMENT_REASONS),

        "Invalid stock adjustment reason.",
      )
      .required(),
  })
  .required()
  .strict();

module.exports = {
  productSchema,
  createProductSchema,
  updateStockSchema,
};
