const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");

const Product = require("../models/product.model");
const StockLedger = require("../models/stockLedger.model");

const AppError = require("../utils/appError");

const { validateCategory } = require("./category.service");

const { saveProductImage, removeNewImage } = require("./imageStorage.service");

const { applyStockMovement } = require("./inventory.service");

const { STOCK_MOVEMENT_TYPES } = require("../constants/inventory.constants");

// Add Product
const addProduct = async (payload, file, userId) => {
  const {
    title,
    price,
    description,
    category: rawCategory,
    stockQuantity = 0,
  } = payload;

  const category = await validateCategory(rawCategory);

  if (!file) {
    throw new AppError("Product image is required.", 400);
  }

  if (!userId) {
    throw new AppError("User identity not found.", 401);
  }

  if (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0) {
    throw new AppError("Invalid stock quantity.", 400);
  }

  const productId = `product-${randomUUID()}`;

  const session = await mongoose.startSession();

  let productImage = null;

  try {
    // Save Product Image
    productImage = await saveProductImage(file);

    await session.withTransaction(async () => {
      // Create Product with Zero Stock
      await Product.create(
        [
          {
            productId,
            title,
            price,
            description,
            category,
            productImage,
            stockQuantity: 0,
            isActive: true,
          },
        ],
        {
          session,
        },
      );

      // Initialize Product Stock
      if (stockQuantity > 0) {
        await applyStockMovement({
          productId,

          movementType: STOCK_MOVEMENT_TYPES.INITIAL_STOCK,

          quantityChange: stockQuantity,

          referenceId: productId,

          performedBy: userId,

          session,
        });
      }
    });
  } catch (error) {
    // Preserve Image if Transaction Commit is Uncertain
    const uncertainCommit = error.hasErrorLabel?.(
      "UnknownTransactionCommitResult",
    );

    // Cleanup Image on Confirmed Failure
    if (!uncertainCommit) {
      await removeNewImage(productImage);
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

// Get All Products
// Get All Products
const getProducts = async (queryParams, currentUser) => {
  const sort = queryParams.sort === "desc" ? -1 : 1;

  const { status = "active" } = queryParams;

  const isAdmin = currentUser?.userType === "admin";

  // Validate Product Status
  if (!["active", "inactive", "all"].includes(status)) {
    throw new AppError("Invalid product status.", 400);
  }

  // Only Admin Can Access Inactive Products
  if (!isAdmin && status !== "active") {
    throw new AppError(
      "You do not have permission to access inactive products.",
      403,
    );
  }

  const filter = {};

  // Prepare Product Filter
  if (status === "active") {
    filter.isActive = {
      $ne: false,
    };
  } else if (status === "inactive") {
    filter.isActive = false;
  }

  const query = Product.find(filter).sort({
    _id: sort,
  });

  // Validate Limit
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
const getSingleProduct = async (productId, currentUser) => {
  const filter = {
    productId,
  };

  if (currentUser?.userType !== "admin") {
    filter.isActive = {
      $ne: false,
    };
  }

  return Product.find(filter).lean();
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
// Soft Delete Product
const deleteProduct = async (productId) => {
  const result = await Product.updateOne(
    {
      productId,
    },
    {
      $set: {
        isActive: false,
      },
    },
  );

  if (!result.matchedCount) {
    throw new AppError("Product not found.", 404);
  }
};

// Validate Existing Stock Adjustment
const formatExistingAdjustment = (record, productId, payload, userId) => {
  const { adjustment, reason } = payload;

  if (
    record.productId !== productId ||
    record.quantityChange !== adjustment ||
    record.performedBy !== userId ||
    record.reason !== reason
  ) {
    throw new AppError(
      "Stock adjustment request ID has already been used.",
      409,
    );
  }

  return {
    alreadyApplied: true,

    product: {
      productId: record.productId,

      stockQuantity: record.stockAfter,
    },
  };
};

// Update Product Stock
const updateProductStock = async (productId, payload, userId) => {
  const { adjustmentRequestId, adjustment, reason } = payload;

  const referenceId = adjustmentRequestId.toLowerCase();

  const session = await mongoose.startSession();

  const adjustmentFilter = {
    referenceId,

    movementType: STOCK_MOVEMENT_TYPES.ADMIN_ADJUSTMENT,
  };

  let result;

  try {
    await session.withTransaction(async () => {
      // Prevent Duplicate Adjustment
      const existingAdjustment = await StockLedger.findOne(adjustmentFilter)
        .session(session)
        .lean();

      if (existingAdjustment) {
        result = formatExistingAdjustment(
          existingAdjustment,
          productId,
          payload,
          userId,
        );

        return;
      }

      // Apply Stock Adjustment
      const movement = await applyStockMovement({
        productId,

        movementType: STOCK_MOVEMENT_TYPES.ADMIN_ADJUSTMENT,

        quantityChange: adjustment,

        referenceId,

        performedBy: userId,

        reason,

        session,
      });

      result = {
        alreadyApplied: false,

        product: movement.product,
      };
    });

    return result;
  } catch (error) {
    // Handle Concurrent Duplicate Requests
    if (error.code === 11000) {
      const existingAdjustment =
        await StockLedger.findOne(adjustmentFilter).lean();

      if (existingAdjustment) {
        return formatExistingAdjustment(
          existingAdjustment,
          productId,
          payload,
          userId,
        );
      }
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

module.exports = {
  addProduct,
  getProducts,
  getSingleProduct,
  updateProduct,
  deleteProduct,
  updateProductStock,
};
