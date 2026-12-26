const categoryService = require("../services/category.service");

// Get All Categories
const getCategories = async (req, res) => {
  const category = await categoryService.getCategories();

  return res.json({
    success: true,
    category,
  });
};

// Add Category
const addCategory = async (req, res) => {
  await categoryService.addCategory(req.body);

  return res.status(201).json({
    success: true,
    message: "Product category successfully added.",
  });
};

// Get Products By Category
const productsByCategories = async (req, res) => {
  const { category } = req.params;

  const product = await categoryService.productsByCategories(category);

  return res.json({
    success: true,
    product,
  });
};

module.exports = {
  getCategories,
  addCategory,
  productsByCategories,
};
