const { randomUUID } = require("node:crypto");

const Product = require("../models/product.model");

const AppError = require("../utils/appError");

const { validateCategory } = require("./category.service");

const { saveProductImage, removeNewImage } = require("./imageStorage.service");

// Add Product
const addProduct = async (payload, file) => {
  const { title, price, description, category: rawCategory } = payload;

  const category = await validateCategory(rawCategory);

  if (!file) {
    throw new AppError("Product image is required.", 400);
  }

  const productId = `product-${randomUUID()}`;

  const productImage = await saveProductImage(file);

  try {
    await Product.create({
      productId,
      title,
      price,
      description,
      category,
      productImage,
    });
  } catch (error) {
    await removeNewImage(productImage);

    throw error;
  }
};

// Get All Products
const getProducts = async (queryParams) => {
  const sort = queryParams.sort === "desc" ? -1 : 1;

  const query = Product.find().sort({
    _id: sort,
  });

  if (queryParams.limit !== undefined) {
    const rawLimit = queryParams.limit;

    if (typeof rawLimit !== "string" || !/^\d+$/.test(rawLimit)) {
      throw new AppError("Invalid limit.", 400);
    }

    const limit = Number(rawLimit);

    if (!Number.isSafeInteger(limit) || limit < 0) {
      throw new AppError("Invalid limit.", 400);
    }

    if (limit > 0) {
      query.limit(limit);
    }
  }

  return query.lean();
};

// Get Single Product
const getSingleProduct = async (productId) => {
  return Product.find({
    productId,
  }).lean();
};

// Update Product
const updateProduct = async (productId, payload, file) => {
  const { title, price, description, category: rawCategory } = payload;

  const category = await validateCategory(rawCategory);

  const updateData = {
    title,
    price,
    description,
    category,
  };

  let newImage = null;

  if (file) {
    newImage = await saveProductImage(file);

    updateData.productImage = newImage;
  }

  try {
    const updatedProduct = await Product.findOneAndUpdate(
      {
        productId,
      },
      {
        $set: updateData,
      },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!updatedProduct) {
      throw new AppError("Product not found.", 404);
    }
  } catch (error) {
    await removeNewImage(newImage);

    throw error;
  }
};

// Delete Product
const deleteProduct = async (productId) => {
  const result = await Product.deleteOne({
    productId,
  });

  if (!result.deletedCount) {
    throw new AppError("Product not found.", 404);
  }
};

module.exports = {
  addProduct,
  getProducts,
  getSingleProduct,
  updateProduct,
  deleteProduct,
};
