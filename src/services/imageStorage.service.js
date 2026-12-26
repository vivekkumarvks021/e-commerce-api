const path = require("node:path");

const fs = require("node:fs/promises");

const { randomUUID } = require("node:crypto");

const AppError = require("../utils/appError");

const {
  PRODUCT_IMAGE_EXTENSIONS,
  MAX_PRODUCT_IMAGE_SIZE,
} = require("../constants/product.constants");

const imageDirectory = path.resolve(__dirname, "../../public/images");

// Validate Basic Image Signature
const isValidImageBuffer = (file) => {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    return false;
  }

  const { buffer, mimetype } = file;

  switch (mimetype) {
    // JPG & JPEG
    case "image/jpg":
    case "image/jpeg":
      return (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      );

    // PNG
    case "image/png":
      return (
        buffer.length >= 8 &&
        buffer
          .subarray(0, 8)
          .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      );

    // WebP
    case "image/webp":
      return (
        buffer.length >= 12 &&
        buffer.toString("latin1", 0, 4) === "RIFF" &&
        buffer.toString("latin1", 8, 12) === "WEBP"
      );

    // AVIF
    case "image/avif": {
      if (buffer.length < 16 || buffer.toString("latin1", 4, 8) !== "ftyp") {
        return false;
      }

      const boxSize = buffer.readUInt32BE(0);

      if (boxSize < 16 || boxSize > buffer.length || (boxSize - 16) % 4 !== 0) {
        return false;
      }

      const brands = ["avif", "avis"];

      // Check Major Brand
      if (brands.includes(buffer.toString("latin1", 8, 12))) {
        return true;
      }

      // Check Compatible Brands
      for (let offset = 16; offset + 4 <= boxSize; offset += 4) {
        const brand = buffer.toString("latin1", offset, offset + 4);

        if (brands.includes(brand)) {
          return true;
        }
      }

      return false;
    }

    // Unsupported Format
    default:
      return false;
  }
};

// Save Product Image
const saveProductImage = async (file) => {
  if (!file) {
    throw new AppError("Product image is required.", 400);
  }

  const extension = PRODUCT_IMAGE_EXTENSIONS[file.mimetype];

  console.log("Extension", extension, isValidImageBuffer(file));

  if (!extension || !isValidImageBuffer(file)) {
    throw new AppError("Invalid product image.", 400);
  }

  if (file.buffer.length > MAX_PRODUCT_IMAGE_SIZE) {
    throw new AppError("Image size cannot exceed 5 MB.", 413);
  }

  const filename = `${randomUUID()}${extension}`;

  await fs.mkdir(imageDirectory, {
    recursive: true,
  });

  await fs.writeFile(path.join(imageDirectory, filename), file.buffer, {
    flag: "wx",
  });

  return `public/images/${filename}`;
};

// Remove Newly Uploaded Image
const removeNewImage = async (imagePath) => {
  if (!imagePath) {
    return;
  }

  const filename = path.basename(imagePath);

  // Only remove generated product image filenames.
  if (
    imagePath !== `public/images/${filename}` ||
    !/^[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(filename)
  ) {
    return;
  }

  try {
    await fs.unlink(path.join(imageDirectory, filename));
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Image cleanup failed:", error.message);
    }
  }
};

module.exports = {
  saveProductImage,
  removeNewImage,
};
