const express = require("express");

const {
  allowedUsers,
  checkUserRole,
} = require("../middlewares/allowedUsers.middleware");

const { validate } = require("../middlewares/validation.middleware");

const { uploadProductImage } = require("../middlewares/upload.middleware");

const {
  productSchema,
  createProductSchema,
  updateStockSchema,
} = require("../validators/product.validator");

const {
  addProduct,
  getProducts,
  getSingleProduct,
  updateProduct,
  deleteProduct,
  reactivateProduct,
  updateProductStock,
  getProductStockHistory,
} = require("../controllers/product.controller");

const productRouter = express.Router();

// Authentication & Authorization
productRouter.use(allowedUsers("admin", "user"));

// Customer & Admin Routes
productRouter.get("/", getProducts);

productRouter.get("/:productId", getSingleProduct);

// Admin Only Access
productRouter.use(checkUserRole("admin"));

// Get Product Stock History
productRouter.get("/:productId/stock-history", getProductStockHistory);

// Add Product
productRouter.post(
  "/",
  uploadProductImage,
  validate(createProductSchema),
  addProduct,
);

// Update Product Details
productRouter.put(
  "/:productId",
  uploadProductImage,
  validate(productSchema),
  updateProduct,
);

// Update Product Stock
productRouter.patch(
  "/:productId/stock",
  validate(updateStockSchema),
  updateProductStock,
);

// Reactivate Product
productRouter.patch("/:productId/reactivate", reactivateProduct);

// Soft Delete Product
productRouter.delete("/:productId", deleteProduct);

module.exports = {
  productRouter,
};
