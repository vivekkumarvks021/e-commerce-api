const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");

const {
  STOCK_MOVEMENT_TYPES,
  STOCK_ADJUSTMENT_REASONS,
} = require("../constants/inventory.constants");

const stockLedgerSchema = new mongoose.Schema(
  {
    ledgerId: {
      type: String,
      required: true,
      unique: true,
      default: () => `LEDGER-${randomUUID()}`,
    },

    productId: {
      type: String,
      required: true,
      trim: true,
    },

    movementType: {
      type: String,
      required: true,
      enum: Object.values(STOCK_MOVEMENT_TYPES),
    },

    quantityChange: {
      type: Number,
      required: true,

      validate: {
        validator: (value) => Number.isSafeInteger(value) && value !== 0,

        message: "Quantity change must be a non-zero integer.",
      },
    },

    stockBefore: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isSafeInteger,
    },

    stockAfter: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isSafeInteger,
    },

    referenceId: {
      type: String,
      required: true,
      trim: true,
    },

    performedBy: {
      type: String,
      required: true,
    },

    reason: {
      type: String,
      enum: Object.values(STOCK_ADJUSTMENT_REASONS),

      required: function () {
        return this.movementType === STOCK_MOVEMENT_TYPES.ADMIN_ADJUSTMENT;
      },
    },
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
  },
);

// Prevent Duplicate Stock Movement
stockLedgerSchema.index(
  {
    productId: 1,
    movementType: 1,
    referenceId: 1,
  },
  {
    unique: true,
  },
);

// Prevent Duplicate Admin Adjustment
stockLedgerSchema.index(
  {
    referenceId: 1,
  },
  {
    unique: true,

    partialFilterExpression: {
      movementType: STOCK_MOVEMENT_TYPES.ADMIN_ADJUSTMENT,
    },

    name: "unique_admin_adjustment_request",
  },
);

// Product-Wise Stock History
stockLedgerSchema.index({
  productId: 1,
  createdAt: -1,
  _id: -1,
});

module.exports = mongoose.model("StockLedger", stockLedgerSchema);
