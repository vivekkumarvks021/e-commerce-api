const AppError = require("./appError");

const { convertPriceToPaise } = require("./price");

// Parse Product Amount Safely
const parseProductAmountInPaise = (value) => {
  if (typeof value !== "string") {
    return null;
  }

  const amount = value.trim();

  if (amount.length > 20 || !/^\d+(\.\d{1,2})?$/.test(amount)) {
    return null;
  }

  try {
    const amountInPaise = convertPriceToPaise(amount);

    if (!Number.isSafeInteger(amountInPaise) || amountInPaise < 0) {
      return null;
    }

    return amountInPaise;
  } catch {
    return null;
  }
};

// Validate Product Price
const isValidProductPrice = (value) => {
  return parseProductAmountInPaise(value) !== null;
};

// Validate And Normalize Product Pricing
const normalizeProductPricing = (price, mrp = price) => {
  const priceInPaise = parseProductAmountInPaise(price);

  const mrpInPaise = parseProductAmountInPaise(mrp);

  if (priceInPaise === null) {
    throw new AppError("Invalid selling price.", 400);
  }

  if (mrpInPaise === null) {
    throw new AppError("Invalid MRP.", 400);
  }

  if (priceInPaise > mrpInPaise) {
    throw new AppError("Selling price cannot exceed MRP.", 400);
  }

  return {
    price: price.trim(),

    mrp: mrp.trim(),
  };
};

// Support Existing Products Without MRP
const formatProductPricing = (product) => ({
  ...product,

  mrp: product.mrp ?? product.price,
});

module.exports = {
  parseProductAmountInPaise,
  isValidProductPrice,
  normalizeProductPricing,
  formatProductPricing,
};
