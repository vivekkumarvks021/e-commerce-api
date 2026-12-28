const { getStockHistory } = require("../services/inventory.service");

const productService = require("../services/product.service");

// Add Product
const addProduct = async (req, res) => {
  await productService.addProduct(req.body, req.file, req.user.userId);

  return res.status(201).json({
    success: true,
    message: "Product added successfully.",
  });
};

// Get All Products
const getProducts = async (req, res) => {
  const products = await productService.getProducts(req.query, req.user);

  return res.json({
    success: true,
    products,
  });
};

// Get Single Product
const getSingleProduct = async (req, res) => {
  const { productId } = req.params;

  const product = await productService.getSingleProduct(productId, req.user);

  return res.json({
    success: true,
    product,
  });
};

// Update Product
const updateProduct = async (req, res) => {
  const { productId } = req.params;

  await productService.updateProduct(productId, req.body, req.file);

  return res.json({
    success: true,
    message: "Product updated successfully.",
  });
};

// Deactivate Product
const deleteProduct = async (req, res) => {
  const { productId } = req.params;

  await productService.deleteProduct(productId);

  return res.json({
    success: true,
    message: "Product deactivated successfully.",
  });
};

// Reactivate Product
const reactivateProduct = async (req, res) => {
  const { productId } = req.params;

  const result = await productService.reactivateProduct(productId);

  return res.json({
    success: true,

    message: result.alreadyActive
      ? "Product is already active."
      : "Product activated successfully.",

    product: result.product,

    alreadyActive: result.alreadyActive,
  });
};

// Update Product Stock
const updateProductStock = async (req, res) => {
  const { productId } = req.params;

  const result = await productService.updateProductStock(
    productId,
    req.body,
    req.user.userId,
  );

  return res.json({
    success: true,

    message: result.alreadyApplied
      ? "Stock adjustment already applied."
      : "Product stock updated successfully.",

    product: result.product,

    alreadyApplied: result.alreadyApplied,
  });
};

// Get Product Stock History - Admin
const getProductStockHistory = async (req, res) => {
  const { productId } = req.params;

  const result = await getStockHistory(productId, req.query, req.user);

  return res.json({
    success: true,

    product: result.product,

    movements: result.movements,

    pagination: result.pagination,
  });
};

module.exports = {
  addProduct,
  getProducts,
  getSingleProduct,
  updateProduct,
  deleteProduct,
  reactivateProduct,
  updateProductStock,
  getProductStockHistory,
};
