const Product = require("../models/product.model");
const StockLedger = require("../models/stockLedger.model");
const { getPagination } = require("../utils/pagination");
const AppError = require("../utils/appError");

const {
  STOCK_MOVEMENT_TYPES,
  STOCK_ADJUSTMENT_REASONS,
  STOCK_ADJUSTMENT_DIRECTIONS,
} = require("../constants/inventory.constants");

// Validate Stock Movement
const validateStockMovement = ({ movementType, quantityChange, reason }) => {
  // Validate Quantity
  if (!Number.isSafeInteger(quantityChange) || quantityChange === 0) {
    throw new AppError("Quantity change must be a non-zero integer.", 400);
  }

  // Validate Movement Type
  if (!Object.values(STOCK_MOVEMENT_TYPES).includes(movementType)) {
    throw new AppError("Invalid stock movement type.", 400);
  }

  switch (movementType) {
    // Initial Stock & Order Cancellation
    case STOCK_MOVEMENT_TYPES.INITIAL_STOCK:

    case STOCK_MOVEMENT_TYPES.ORDER_CANCELLED: {
      if (quantityChange < 0) {
        throw new AppError("Stock movement requires a positive quantity.", 400);
      }

      break;
    }

    // Order Placement
    case STOCK_MOVEMENT_TYPES.ORDER_PLACED: {
      if (quantityChange > 0) {
        throw new AppError("Order placement requires stock deduction.", 400);
      }

      break;
    }

    // Admin Adjustment
    case STOCK_MOVEMENT_TYPES.ADMIN_ADJUSTMENT: {
      if (!Object.values(STOCK_ADJUSTMENT_REASONS).includes(reason)) {
        throw new AppError("Invalid stock adjustment reason.", 400);
      }

      const direction = STOCK_ADJUSTMENT_DIRECTIONS[reason];

      if (direction === "INCREASE" && quantityChange < 0) {
        throw new AppError(
          "The selected reason only supports stock increase.",
          400,
        );
      }

      if (direction === "DECREASE" && quantityChange > 0) {
        throw new AppError(
          "The selected reason only supports stock decrease.",
          400,
        );
      }

      break;
    }
  }
};

// Apply Stock Movement
const applyStockMovement = async ({
  productId,
  movementType,
  quantityChange,
  referenceId,
  performedBy,
  reason,
  session,
}) => {
  // Ensure Active Transaction
  if (!session || !session.inTransaction()) {
    throw new AppError("An active inventory transaction is required.", 500);
  }

  // Validate Input
  if (
    [productId, referenceId, performedBy].some(
      (value) => typeof value !== "string" || !value.trim(),
    )
  ) {
    throw new AppError("Invalid stock movement information.", 400);
  }

  validateStockMovement({
    movementType,
    quantityChange,
    reason,
  });

  // Prepare Stock Update Filter
  const filter = {
    productId,
  };

  // Prevent Negative Stock
  if (quantityChange < 0) {
    filter.stockQuantity = {
      $gte: Math.abs(quantityChange),
      $lte: Number.MAX_SAFE_INTEGER,
    };
  } else {
    // Prevent Integer Overflow
    filter.stockQuantity = {
      $gte: 0,
      $lte: Number.MAX_SAFE_INTEGER - quantityChange,
    };
  }

  // Prevent Purchase of Inactive Products
  if (movementType === STOCK_MOVEMENT_TYPES.ORDER_PLACED) {
    filter.isActive = {
      $ne: false,
    };
  }

  // Atomically Update Product Stock
  const product = await Product.findOneAndUpdate(
    filter,
    {
      $inc: {
        stockQuantity: quantityChange,
      },
    },
    {
      new: true,
      session,
    },
  )
    .select("productId title stockQuantity -_id")
    .lean();

  // Handle Failed Stock Update
  if (!product) {
    const existingProduct = await Product.findOne({
      productId,
    })
      .select("productId title stockQuantity isActive -_id")
      .session(session)
      .lean();

    if (!existingProduct) {
      throw new AppError("Product not found.", 404);
    }

    // Validate Product Availability
    if (
      movementType === STOCK_MOVEMENT_TYPES.ORDER_PLACED &&
      existingProduct.isActive === false
    ) {
      throw new AppError("Product is no longer available.", 409, {
        code: "PRODUCT_UNAVAILABLE",
        productId,
      });
    }

    // Validate Existing Stock
    if (
      !Number.isSafeInteger(existingProduct.stockQuantity) ||
      existingProduct.stockQuantity < 0
    ) {
      throw new AppError("Product stock is not initialized correctly.", 409, {
        code: "INVALID_STOCK",
        productId,
      });
    }

    // Insufficient Stock
    if (quantityChange < 0) {
      throw new AppError("Insufficient stock.", 409, {
        code: "INSUFFICIENT_STOCK",

        productId,

        title: existingProduct.title,

        requestedQuantity: Math.abs(quantityChange),

        availableQuantity: existingProduct.stockQuantity,
      });
    }

    // Maximum Stock Limit
    throw new AppError("Maximum stock quantity exceeded.", 409, {
      code: "STOCK_LIMIT_EXCEEDED",
      productId,
    });
  }

  // Calculate Stock Before & After
  const stockAfter = product.stockQuantity;

  const stockBefore = stockAfter - quantityChange;

  if (
    !Number.isSafeInteger(stockBefore) ||
    !Number.isSafeInteger(stockAfter) ||
    stockBefore < 0 ||
    stockAfter < 0
  ) {
    throw new AppError("Invalid stock quantity after update.", 500);
  }

  // Prepare Ledger Data
  const ledgerData = {
    productId,
    movementType,
    quantityChange,
    stockBefore,
    stockAfter,
    referenceId,
    performedBy,
  };

  // Add Reason for Admin Adjustment
  if (movementType === STOCK_MOVEMENT_TYPES.ADMIN_ADJUSTMENT) {
    ledgerData.reason = reason;
  }

  // Create Stock Ledger Entry
  const [ledger] = await StockLedger.create([ledgerData], {
    session,
  });

  // Return Updated Stock
  return {
    product: {
      productId: product.productId,
      stockQuantity: stockAfter,
    },

    ledger: ledger.toObject(),
  };
};

// Get Product Stock History - Admin
const getStockHistory = async (productId, queryParams, currentUser) => {
  // Validate User Identity
  if (!currentUser?.userId) {
    throw new AppError("User identity not found.", 401);
  }

  // Validate Admin Access
  if (currentUser.userType !== "admin") {
    throw new AppError(
      "You do not have permission to access this resource.",
      403,
    );
  }

  const { movementType = "" } = queryParams;

  const { page, limit, skip } = getPagination(queryParams, 100);

  // Validate Query Parameter
  if (typeof movementType !== "string") {
    throw new AppError("Invalid movement type.", 400);
  }

  // Fetch Product Information
  const product = await Product.findOne({
    productId,
  })
    .select("productId title stockQuantity isActive -_id")
    .lean();

  if (!product) {
    throw new AppError("Product not found.", 404);
  }

  const filter = {
    productId,
  };

  // Filter By Movement Type
  if (movementType.trim()) {
    const normalizedMovementType = movementType.trim().toUpperCase();

    if (!Object.values(STOCK_MOVEMENT_TYPES).includes(normalizedMovementType)) {
      throw new AppError("Invalid stock movement type.", 400);
    }

    filter.movementType = normalizedMovementType;
  }

  // Fetch Stock History
  const [movements, total] = await Promise.all([
    StockLedger.find(filter)
      .select(
        "ledgerId productId movementType quantityChange stockBefore stockAfter referenceId performedBy reason createdAt -_id",
      )
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip(skip)
      .limit(limit)
      .lean(),

    StockLedger.countDocuments(filter),
  ]);

  return {
    product,

    movements,

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

module.exports = {
  applyStockMovement,
  getStockHistory,
};
