const mongoose = require("mongoose");

const categorySchema = new mongoose.Schema({
  categories: [
    {
      categoryId: {
        type: String,
        required: true,
      },

      categoryName: {
        type: String,
        required: true,
      },
    },
  ],
});

module.exports = mongoose.model("Category", categorySchema, "categories");
