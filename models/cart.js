const mongoose = require("mongoose");

const cartItemSchema = new mongoose.Schema(
  {
    productId: {
      type: String,
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isInteger,
    },
  },
  {
    _id: false,
  },
);

const cartSchema = new mongoose.Schema({
  cartId: {
    type: String,
    required: true,
    unique: true,
  },

  userId: {
    type: String,
    required: true,
    unique: true,
  },

  products: {
    type: [cartItemSchema],
    default: [],
  },

  date: {
    type: Date,
    default: Date.now,
  },
});

// module.exports = mongoose.model("Cart", cartSchema);
module.exports = require("../src/models/cart.model");
