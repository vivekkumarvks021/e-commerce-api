const express = require("express");

const { allowedUsers } = require("../middlewares/allowedUsers.middleware");

const { validate } = require("../middlewares/validation.middleware");

const { uploadProductImage } = require("../middlewares/upload.middleware");

const { productSchema } = require("../validators/product.validator");

const {
  addProduct,
  getProducts,
  getSingleProduct,
  updateProduct,
  deleteProduct,
} = require("../controllers/product.controller");

const productRouter = express.Router();

// Customer & Admin Routes
productRouter.get("/", allowedUsers("admin", "user"), getProducts);

productRouter.get(
  "/:productId",
  allowedUsers("admin", "user"),
  getSingleProduct,
);

// Admin Only Routes
productRouter.post(
  "/",
  allowedUsers("admin"),
  uploadProductImage,
  validate(productSchema),
  addProduct,
);

productRouter.put(
  "/:productId",
  allowedUsers("admin"),
  uploadProductImage,
  validate(productSchema),
  updateProduct,
);

productRouter.delete("/:productId", allowedUsers("admin"), deleteProduct);

module.exports = {
  productRouter,
};
