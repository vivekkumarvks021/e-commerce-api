const mongoose = require("mongoose");

const { randomUUID } = require("node:crypto");

const {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} = require("../constants/order.constants");

const { INVENTORY_STATUS } = require("../constants/inventory.constants");

const { DISCOUNT_TYPES } = require("../constants/coupon.constants");

const { Schema } = mongoose;

// Money Field
const moneyField = (required = true) => ({
  type: Number,
  required,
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

    unitMrpInPaise: moneyField(false),

    totalInPaise: moneyField(),

    mrpTotalInPaise: moneyField(false),

    productDiscountInPaise: moneyField(false),
  },
  { _id: false },
);

// Coupon Snapshot
const couponSnapshotSchema = new Schema(
  {
    couponId: {
      type: String,
      required: true,
    },

    code: {
      type: String,
      required: true,
    },

    description: {
      type: String,
      default: "",
    },

    discountType: {
      type: String,
      enum: Object.values(DISCOUNT_TYPES),
      required: true,
    },

    discountValue: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },

    discountInPaise: {
      ...moneyField(),
      min: 1,
    },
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

    // Total MRP Before Discounts
    mrpSubtotalInPaise: moneyField(false),

    // Selling Price Subtotal
    subtotalInPaise: moneyField(),

    // Product Level Discount
    productDiscountInPaise: moneyField(false),

    // Coupon Discount
    couponDiscountInPaise: moneyField(false),

    // Delivery Charges
    deliveryChargeInPaise: {
      ...moneyField(),
      default: 0,
    },

    // Final Payable Amount
    totalInPaise: moneyField(),

    // Product Discount + Coupon Discount
    totalSavingsInPaise: moneyField(false),

    // Applied Coupon Snapshot
    coupon: {
      type: couponSnapshotSchema,
      default: undefined,
    },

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

// Validate Pricing Snapshot For New Orders
orderSchema.pre("validate", function () {
  // Preserve Compatibility With Existing Orders
  if (!this.isNew) {
    return;
  }

  const requiredPricingFields = [
    "mrpSubtotalInPaise",
    "productDiscountInPaise",
    "couponDiscountInPaise",
    "totalSavingsInPaise",
  ];

  for (const field of requiredPricingFields) {
    if (this[field] == null) {
      this.invalidate(field, `${field} is required.`);
    }
  }

  const requiredItemFields = [
    "unitMrpInPaise",
    "mrpTotalInPaise",
    "productDiscountInPaise",
  ];

  for (const [index, item] of this.items.entries()) {
    for (const field of requiredItemFields) {
      if (item[field] == null) {
        this.invalidate(`items.${index}.${field}`, `${field} is required.`);
      }
    }
  }

  // Validate Coupon Snapshot
  const couponDiscount = this.coupon?.discountInPaise ?? 0;

  if (couponDiscount !== this.couponDiscountInPaise) {
    this.invalidate(
      "couponDiscountInPaise",
      "Coupon discount does not match coupon snapshot.",
    );
  }
});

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

// Customer Coupon Usage Index
orderSchema.index({
  userId: 1,
  "coupon.couponId": 1,
  status: 1,
});

module.exports = mongoose.model("Order", orderSchema, "orders");
