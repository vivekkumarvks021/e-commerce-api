const express = require("express");
const multer = require("multer");

const validate = require("../../middleware/validation");
const asyncMiddleware = require("../../middleware/asyncMiddleware");
const checkAdmin = require("../../middleware/admin");

const product = require("./product");
const categories = require("./categories");

const router = express.Router();

const allowedImageTypes = ["image/jpeg", "image/png", "image/webp"];

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 10,
  },

  fileFilter: (req, file, cb) => {
    if (!allowedImageTypes.includes(file.mimetype)) {
      return cb(new Error("Only JPEG, PNG and WebP images are allowed."));
    }

    cb(null, true);
  },
});

const uploadProductImage = (req, res, next) => {
  upload.single("productImage")(req, res, (error) => {
    if (error) {
      return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
        success: false,
        message: error.message,
      });
    }

    next();
  });
};

// Customer & Admin Routes

router.get("/", asyncMiddleware(product.getProducts));

router.get("/categories", asyncMiddleware(categories.getCategories));

router.get(
  "/categories/:category",
  asyncMiddleware(categories.productsByCategories),
);

router.get("/:productId", asyncMiddleware(product.getSingleProduct));

// Admin Only Routes

router.post(
  "/",
  checkAdmin,
  uploadProductImage,
  validate(product.productSchema),
  asyncMiddleware(product.product),
);

router.post(
  "/add-category",
  checkAdmin,
  validate(categories.categorychema),
  asyncMiddleware(categories.addCategory),
);

router.put(
  "/:productId",
  checkAdmin,
  uploadProductImage,
  validate(product.productSchema),
  asyncMiddleware(product.updateProduct),
);

router.delete(
  "/:productId",
  checkAdmin,
  asyncMiddleware(product.deleteProduct),
);

module.exports = router;
