const productService = require("../services/product.service");

// Add Product
const addProduct = async (req, res) => {
  await productService.addProduct(req.body, req.file);

  return res.status(201).json({
    success: true,
    message: "Product added successfully.",
  });
};

// Get All Products
const getProducts = async (req, res) => {
  const products = await productService.getProducts(req.query);

  return res.json({
    success: true,
    products,
  });
};

// Get Single Product
const getSingleProduct = async (req, res) => {
  const { productId } = req.params;

  const product = await productService.getSingleProduct(productId);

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

// Delete Product
const deleteProduct = async (req, res) => {
  const { productId } = req.params;

  await productService.deleteProduct(productId);

  return res.json({
    success: true,
    message: "Product deleted successfully.",
  });
};

module.exports = {
  addProduct,
  getProducts,
  getSingleProduct,
  updateProduct,
  deleteProduct,
};
