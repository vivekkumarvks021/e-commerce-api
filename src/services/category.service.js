const { randomUUID } = require("node:crypto");

const Category = require("../models/category.model");

const Product = require("../models/product.model");

const AppError = require("../utils/appError");

const CATEGORY_DOCUMENT_ID = "000000000000000000000001";

// Normalize Category Name
const normalizeCategory = (categoryName) => categoryName.trim().toLowerCase();

// Get Or Create Category Document
const getOrCreateCategoryDocument = async () => {
  const existingDocument = await Category.findOne().sort({ _id: 1 });

  if (existingDocument) {
    return existingDocument;
  }

  try {
    return await Category.findOneAndUpdate(
      {
        _id: CATEGORY_DOCUMENT_ID,
      },
      {
        $setOnInsert: {
          categories: [],
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      },
    );
  } catch (error) {
    if (error.code === 11000) {
      const document = await Category.findById(CATEGORY_DOCUMENT_ID);

      if (document) {
        return document;
      }
    }

    throw error;
  }
};

// Get All Categories
const getCategories = async () => {
  const document = await Category.findOne().sort({ _id: 1 }).lean();

  return document?.categories || [];
};

// Validate Existing Category
const validateCategory = async (rawCategory) => {
  const categoryName = normalizeCategory(rawCategory);

  const exists = await Category.exists({
    "categories.categoryName": categoryName,
  });

  if (!exists) {
    throw new AppError("Invalid product category.", 400);
  }

  return categoryName;
};

// Add Category
const addCategory = async (payload) => {
  const categoryName = normalizeCategory(payload.categoryName);

  const document = await getOrCreateCategoryDocument();

  const categoryObject = {
    categoryId: `CAT-${randomUUID()}`,
    categoryName,
  };

  const updatedDocument = await Category.findOneAndUpdate(
    {
      _id: document._id,

      "categories.categoryName": {
        $ne: categoryName,
      },
    },
    {
      $push: {
        categories: categoryObject,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!updatedDocument) {
    throw new AppError("Category already exists.", 409);
  }
};

// Get Products By Category
const productsByCategories = async (category) => {
  const categoryName = normalizeCategory(category);

  return Product.find({
    category: categoryName,
    isActive: {
      $ne: false,
    },
  })
    .collation({
      locale: "en",
      strength: 2,
    })
    .lean();
};

module.exports = {
  getCategories,
  validateCategory,
  addCategory,
  productsByCategories,
};
