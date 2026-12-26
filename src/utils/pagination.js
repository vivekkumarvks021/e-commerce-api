const AppError = require("./appError");

const getPagination = (query, maxLimit = 50) => {
  const rawPage = query.page ?? "1";

  const rawLimit = query.limit ?? "10";

  if (
    typeof rawPage !== "string" ||
    typeof rawLimit !== "string" ||
    !/^\d+$/.test(rawPage) ||
    !/^\d+$/.test(rawLimit)
  ) {
    throw new AppError("Invalid pagination parameters.", 400);
  }

  const page = Number(rawPage);

  const limit = Number(rawLimit);

  const skip = (page - 1) * limit;

  if (
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(limit) ||
    !Number.isSafeInteger(skip) ||
    page < 1 ||
    limit < 1 ||
    limit > maxLimit
  ) {
    throw new AppError("Invalid pagination parameters.", 400);
  }

  return {
    page,
    limit,
    skip,
  };
};

module.exports = {
  getPagination,
};
