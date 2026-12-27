const Yup = require("yup");

const {
  STOCK_ADJUSTMENT_REASONS,
} = require("../constants/inventory.constants");

// Product Details Validation
const productSchema = Yup.object().shape({
  title: Yup.string().trim().min(3).required(),

  price: Yup.string()
    .trim()
    .matches(/^\d+(\.\d{1,2})?$/, "Enter a valid price")
    .required(),

  description: Yup.string().trim().required(),

  category: Yup.string().trim().required(),
});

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
