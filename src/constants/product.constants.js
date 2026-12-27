const PRODUCT_IMAGE_EXTENSIONS = Object.freeze({
  "image/jpg": ".jpg",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
});

const ALLOWED_IMAGE_TYPES = Object.keys(PRODUCT_IMAGE_EXTENSIONS);

const MAX_PRODUCT_IMAGE_SIZE = 5 * 1024 * 1024;

const LOW_STOCK_THRESHOLD = 5;

module.exports = {
  PRODUCT_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_TYPES,
  MAX_PRODUCT_IMAGE_SIZE,
  LOW_STOCK_THRESHOLD,
};
