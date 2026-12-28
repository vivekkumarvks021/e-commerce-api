const mongoose = require("mongoose");

const {
  isValidProductPrice,
  parseProductAmountInPaise,
} = require("../utils/productPricing");

const productSchema = new mongoose.Schema(
  {
    productId: {
      type: String,
      required: true,
      unique: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    // Maximum Retail Price
    mrp: {
      type: String,
      trim: true,
      maxlength: 20,

      validate: {
        validator: (value) => value == null || isValidProductPrice(value),

        message: "Invalid MRP.",
      },
    },

    // Current Selling Price
    price: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,

      validate: {
        validator: isValidProductPrice,

        message: "Invalid selling price.",
      },
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    productImage: {
      type: String,
      required: true,
    },

    category: {
      type: String,
      required: true,
      trim: true,
    },

    stockQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,

      validate: {
        validator: Number.isSafeInteger,

        message: "Stock quantity must be a valid integer.",
      },
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

// Validate Selling Price Against MRP
productSchema.pre("validate", function () {
  // Support Existing Products Without MRP
  if (this.mrp == null) {
    return;
  }

  const priceInPaise = parseProductAmountInPaise(this.price);

  const mrpInPaise = parseProductAmountInPaise(this.mrp);

  if (
    priceInPaise !== null &&
    mrpInPaise !== null &&
    priceInPaise > mrpInPaise
  ) {
    this.invalidate("price", "Selling price cannot exceed MRP.");
  }
});

module.exports = mongoose.model("Product", productSchema);
