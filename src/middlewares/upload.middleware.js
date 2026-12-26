const multer = require("multer");

const AppError = require("../utils/appError");

const {
  ALLOWED_IMAGE_TYPES,
  MAX_PRODUCT_IMAGE_SIZE,
} = require("../constants/product.constants");

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_PRODUCT_IMAGE_SIZE,
    files: 1,
    fields: 10,
  },

  fileFilter: (req, file, cb) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      return cb(
        new AppError("Only JPEG, PNG and WebP images are allowed.", 400),
      );
    }

    cb(null, true);
  },
});

const uploadProductImage = (req, res, next) => {
  upload.single("productImage")(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof AppError) {
      return next(error);
    }

    if (error instanceof multer.MulterError) {
      return next(
        new AppError(
          error.message,
          error.code === "LIMIT_FILE_SIZE" ? 413 : 400,
        ),
      );
    }

    return next(error);
  });
};

module.exports = {
  uploadProductImage,
};
