const dbProducts = require("../../models/product");
const dbCategories = require("../../models/category");
const Yup = require("yup");
const path = require("path");
const fs = require("node:fs/promises");
const { randomUUID } = require("node:crypto");

const imageDirectory = path.join(__dirname, "../../public/images");

const imageExtensions = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

// Save Image
const saveProductImage = async (file) => {
  const extension = imageExtensions[file.mimetype];

  const filename = `${randomUUID()}${extension}`;

  await fs.mkdir(imageDirectory, { recursive: true });

  await fs.writeFile(path.join(imageDirectory, filename), file.buffer);

  return `public/images/${filename}`;
};

// Cleanup Newly Uploaded Image
const removeNewImage = async (imagePath) => {
  if (!imagePath) return;

  await fs
    .unlink(path.join(imageDirectory, path.basename(imagePath)))
    .catch(() => {});
};

// Product Validation
const productSchema = Yup.object().shape({
  title: Yup.string().trim().min(3).required(),

  price: Yup.string()
    .trim()
    .matches(/^\d+(\.\d{1,2})?$/, "Enter a valid price")
    .required(),

  description: Yup.string().trim().required(),

  category: Yup.string().trim().required(),
});

// Add Product
const product = async (req, res) => {
  const { title, price, description, category: rawCategory } = req.body;

  const category = rawCategory.trim().toLowerCase();

  // Validate Category
  const categoryExists = await dbCategories.exists({
    "categories.categoryName": category,
  });

  if (!categoryExists) {
    return res.status(400).json({
      success: false,
      message: "Invalid product category.",
    });
  }

  // Validate Product Image
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "Product image is required.",
    });
  }

  const productId = `product-${randomUUID()}`;

  const productImage = await saveProductImage(req.file);

  try {
    await new dbProducts({
      productId,
      title,
      price,
      description,
      category,
      productImage,
    }).save();
  } catch (error) {
    await removeNewImage(productImage);
    throw error;
  }

  res.status(201).json({
    success: true,
    message: "Product added successfully.",
  });
};

// Get All Products
const getProducts = async (req, res) => {
  const sort = req.query.sort === "desc" ? -1 : 1;

  const query = dbProducts.find().sort({ _id: sort });

  if (req.query.limit !== undefined) {
    const limit = Number(req.query.limit);

    if (!Number.isSafeInteger(limit) || limit < 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid limit.",
      });
    }

    if (limit > 0) {
      query.limit(limit);
    }
  }

  const products = await query;

  res.json({
    success: true,
    products,
  });
};

// Get Single Product
const getSingleProduct = async (req, res) => {
  const { productId } = req.params;

  const product = await dbProducts.find({ productId });

  res.json({
    success: true,
    product,
  });
};

// Update Product
const updateProduct = async (req, res) => {
  const { productId } = req.params;

  const { title, price, description, category: rawCategory } = req.body;

  const category = rawCategory.trim().toLowerCase();

  // Validate Category
  const categoryExists = await dbCategories.exists({
    "categories.categoryName": category,
  });

  if (!categoryExists) {
    return res.status(400).json({
      success: false,
      message: "Invalid product category.",
    });
  }

  const updateData = {
    title,
    price,
    description,
    category,
  };

  let newImage = null;

  // Update Image Only If Provided
  if (req.file) {
    newImage = await saveProductImage(req.file);
    updateData.productImage = newImage;
  }

  let updatedProduct;

  try {
    updatedProduct = await dbProducts.findOneAndUpdate(
      { productId },
      { $set: updateData },
      {
        new: true,
        runValidators: true,
      },
    );
  } catch (error) {
    await removeNewImage(newImage);
    throw error;
  }

  if (!updatedProduct) {
    await removeNewImage(newImage);

    return res.status(404).json({
      success: false,
      message: "Product not found.",
    });
  }

  res.json({
    success: true,
    message: "Product updated successfully.",
  });
};

// Delete Product
const deleteProduct = async (req, res) => {
  const { productId } = req.params;

  const deletedProduct = await dbProducts.deleteOne({
    productId,
  });

  if (!deletedProduct.deletedCount) {
    return res.status(404).json({
      success: false,
      message: "Product not found.",
    });
  }

  res.json({
    success: true,
    message: "Product deleted successfully.",
  });
};

module.exports = {
  product,
  productSchema,
  getProducts,
  getSingleProduct,
  updateProduct,
  deleteProduct,
};
