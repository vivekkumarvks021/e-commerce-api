const mongoose = require("mongoose");

const {
  ADDRESS_TYPES,
  MAX_SAVED_ADDRESSES,
} = require("../constants/address.constants");

const { Schema } = mongoose;

// Saved Address Schema
const savedAddressSchema = new Schema(
  {
    addressId: {
      type: String,
      required: true,
    },

    addressType: {
      type: String,
      enum: ADDRESS_TYPES,
      required: true,
    },

    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    mobile: {
      type: String,
      required: true,
      match: /^[6-9]\d{9}$/,
    },

    addressLine1: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 200,
    },

    addressLine2: {
      type: String,
      default: "",
      trim: true,
      maxlength: 200,
    },

    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    state: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    pinCode: {
      type: String,
      required: true,
      match: /^[1-9]\d{5}$/,
    },

    country: {
      type: String,
      enum: ["India"],
      default: "India",
      required: true,
    },
  },
  {
    _id: false,
  },
);

// User Address Book
const addressSchema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
    },

    addresses: {
      type: [savedAddressSchema],

      default: [],

      validate: {
        validator: (addresses) => addresses.length <= MAX_SAVED_ADDRESSES,

        message: `Maximum ${MAX_SAVED_ADDRESSES} addresses are allowed.`,
      },
    },

    defaultAddressId: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,

    optimisticConcurrency: true,
  },
);

module.exports = mongoose.model("Address", addressSchema);
