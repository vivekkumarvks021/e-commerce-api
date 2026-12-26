const express = require("express");

const { allowedUsers } = require("../middlewares/allowedUsers.middleware");

const { validate } = require("../middlewares/validation.middleware");

const { cartSchema } = require("../validators/cart.validator");

const { getMyCart, saveMyCart } = require("../controllers/cart.controller");

const cartRouter = express.Router();

// Get Current User Cart
cartRouter.get("/me", allowedUsers("admin", "user"), getMyCart);

// Create Or Update Current User Cart
cartRouter.put(
  "/me",
  allowedUsers("admin", "user"),
  validate(cartSchema),
  saveMyCart,
);

module.exports = {
  cartRouter,
};
