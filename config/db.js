const mongoose = require("mongoose");

const DB_URL =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/ecommerceapp";

const connectDB = async () => {
  await mongoose.connect(DB_URL);

  console.log("MongoDB connected successfully.");
};

module.exports = { connectDB };
