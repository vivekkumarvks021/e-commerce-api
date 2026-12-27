const mongoose = require("mongoose");

const { randomUUID } = require("node:crypto");

const {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} = require("../constants/order.constants");
const { INVENTORY_STATUS } = require("../constants/inventory.constants");

const { Schema } = mongoose;

const moneyField = () => ({
  type: Number,
  required: true,
  min: 0,
  validate: {
    validator: Number.isSafeInteger,
    message: "Amount must be an integer in paise.",
  },
});

// Order Item Snapshot
const orderItemSchema = new Schema(
  {
    productId: {
      type: String,
      required: true,
    },

    title: {
      type: String,
      required: true,
    },

    productImage: {
      type: String,
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    unitPriceInPaise: moneyField(),

    totalInPaise: moneyField(),
  },
  { _id: false },
);

// Shipping Address Schema
const shippingAddressSchema = new Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    mobile: {
      type: String,
      required: true,
    },

    addressLine1: {
      type: String,
      required: true,
      trim: true,
    },

    addressLine2: {
      type: String,
      default: "",
      trim: true,
    },

    city: {
      type: String,
      required: true,
      trim: true,
    },

    state: {
      type: String,
      required: true,
      trim: true,
    },

    pinCode: {
      type: String,
      required: true,
    },

    country: {
      type: String,
      enum: ["India"],
      default: "India",
      required: true,
    },
  },
  { _id: false },
);

// Status History Schema
const statusHistorySchema = new Schema(
  {
    status: {
      type: String,
      required: true,
    },

    updatedAt: {
      type: Date,
      required: true,
    },

    updatedBy: {
      type: String,
      required: true,
    },
  },
  { _id: false },
);

// Shipment Schema
const shipmentSchema = new Schema(
  {
    courierName: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    trackingNumber: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    shippedAt: {
      type: Date,
    },

    estimatedDeliveryDate: {
      type: Date,
    },

    deliveredAt: {
      type: Date,
    },
  },
  { _id: false },
);

// Order Schema
const orderSchema = new Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      default: () => `ORD-${randomUUID()}`,
    },

    userId: {
      type: String,
      required: true,
    },

    checkoutRequestId: {
      type: String,
      required: true,
    },

    requestHash: {
      type: String,
      required: true,
    },

    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "Order must contain at least one product.",
      },
    },

    shippingAddress: {
      type: shippingAddressSchema,
      required: true,
    },

    subtotalInPaise: moneyField(),

    deliveryChargeInPaise: {
      ...moneyField(),
      default: 0,
    },

    totalInPaise: moneyField(),

    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: "PLACED",
    },

    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: "COD",
    },

    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "PENDING",
    },

    paymentConfirmedAt: {
      type: Date,
      default: null,
    },

    paymentConfirmedBy: {
      type: String,
      default: null,
    },

    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },

    shipment: {
      type: shipmentSchema,
      default: undefined,
    },
    inventoryStatus: {
      type: String,
      enum: Object.values(INVENTORY_STATUS),
      default: INVENTORY_STATUS.NOT_TRACKED,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

// Prevent Duplicate Checkout Requests
orderSchema.index(
  {
    userId: 1,
    checkoutRequestId: 1,
  },
  {
    unique: true,
  },
);

// Customer Order Listing Index
orderSchema.index({
  userId: 1,
  createdAt: -1,
});

module.exports = mongoose.model("Order", orderSchema, "orders");
