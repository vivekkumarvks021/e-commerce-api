const mongoose = require("mongoose");

const stockAdjustmentSchema = new mongoose.Schema(
  {
    adjustmentRequestId: {
      type: String,
      required: true,
      unique: true,
    },

    productId: {
      type: String,
      required: true,
    },

    adjustment: {
      type: Number,
      required: true,
      validate: {
        validator: (value) => Number.isSafeInteger(value) && value !== 0,
      },
    },

    adjustedBy: {
      type: String,
      required: true,
    },

    stockQuantityAfter: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isSafeInteger,
    },
  },
  {
    timestamps: true,
  },
);

module.exports = mongoose.model("StockAdjustment", stockAdjustmentSchema);
