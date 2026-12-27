require("dotenv").config();

const mongoose = require("mongoose");

const { connectDB } = require("../config/db");

const Product = require("../models/product.model");
const StockLedger = require("../models/stockLedger.model");

const initializeInventory = async () => {
  try {
    await connectDB();

    // Initialize Missing Stock Quantity
    const stockResult = await Product.updateMany(
      {
        stockQuantity: {
          $exists: false,
        },
      },
      {
        $set: {
          stockQuantity: 0,
        },
      },
    );

    // Initialize Missing Active Status
    const activeResult = await Product.updateMany(
      {
        isActive: {
          $exists: false,
        },
      },
      {
        $set: {
          isActive: true,
        },
      },
    );

    // Create StockLedger Indexes
    await StockLedger.createIndexes();

    console.log("Inventory initialized successfully.");

    console.log(`Stock quantity initialized: ${stockResult.modifiedCount}`);

    console.log(`Active status initialized: ${activeResult.modifiedCount}`);

    console.log("StockLedger indexes created successfully.");
  } finally {
    await mongoose.disconnect();
  }
};

initializeInventory().catch((error) => {
  console.error("Inventory initialization failed:", error);
  process.exitCode = 1;
});
