const AppError = require("./appError");

const convertPriceToPaise = (price) => {
  const value = String(price).trim();

  if (!/^\d+(\.\d{1,2})?$/.test(value)) {
    throw new AppError("Invalid product price.", 409);
  }

  const [rupees, paise = ""] = value.split(".");

  const amount = BigInt(rupees) * 100n + BigInt(paise.padEnd(2, "0"));

  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new AppError("Invalid product amount.", 409);
  }

  return Number(amount);
};

module.exports = {
  convertPriceToPaise,
};
