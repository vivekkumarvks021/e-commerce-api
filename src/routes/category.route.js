const express = require("express");

const { allowedUsers } = require("../middlewares/allowedUsers.middleware");

const { validate } = require("../middlewares/validation.middleware");

const { categorySchema } = require("../validators/category.validator");

const {
  getCategories,
  addCategory,
  productsByCategories,
} = require("../controllers/category.controller");

const categoryRouter = express.Router();

// Customer & Admin Routes
categoryRouter.get("/categories", allowedUsers("admin", "user"), getCategories);

categoryRouter.get(
  "/categories/:category",
  allowedUsers("admin", "user"),
  productsByCategories,
);

// Admin Only Routes
categoryRouter.post(
  "/add-category",
  allowedUsers("admin"),
  validate(categorySchema),
  addCategory,
);

module.exports = {
  categoryRouter,
};
