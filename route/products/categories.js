const dbCategories = require("../../models/category");
const dbProducts = require("../../models/product");
const Yup = require("yup");
const { randomUUID } = require("node:crypto");

const CATEGORY_DOCUMENT_ID = "000000000000000000000001";

const categorychema = Yup.object().shape({
  categoryName: Yup.string().trim().min(2).max(80).required(),
});

// Get Or Create Category Document
const getOrCreateCategoryDocument = async () => {
  const existing = await dbCategories.findOne().sort({ _id: 1 });

  if (existing) return existing;

  try {
    return await dbCategories.findOneAndUpdate(
      { _id: CATEGORY_DOCUMENT_ID },
      { $setOnInsert: { categories: [] } },
      { upsert: true, new: true },
    );
  } catch (error) {
    if (error.code === 11000) {
      return dbCategories.findById(CATEGORY_DOCUMENT_ID);
    }

    throw error;
  }
};

// Get All Categories
const getCategories = async (req, res) => {
  const document = await dbCategories.findOne().sort({ _id: 1 });

  res.json({
    success: true,
    category: document?.categories || [],
  });
};

// Add Category
const addCategory = async (req, res) => {
  const categoryName = req.body.categoryName.trim().toLowerCase();

  const document = await getOrCreateCategoryDocument();

  const categoryObject = {
    categoryId: `CAT-${randomUUID()}`,
    categoryName,
  };

  const updatedDocument = await dbCategories.findOneAndUpdate(
    {
      _id: document._id,
      "categories.categoryName": { $ne: categoryName },
    },
    {
      $push: { categories: categoryObject },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!updatedDocument) {
    return res.status(409).json({
      success: false,
      message: "Category already exists.",
    });
  }

  res.status(201).json({
    success: true,
    message: "Product category successfully added.",
  });
};

// Get Products By Category
const productsByCategories = async (req, res) => {
  const category = req.params.category.trim().toLowerCase();

  const product = await dbProducts
    .find({ category })
    .collation({ locale: "en", strength: 2 });

  res.json({
    success: true,
    product,
  });
};

module.exports = {
  addCategory,
  getCategories,
  productsByCategories,
  categorychema,
};
