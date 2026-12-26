const AppError = require("../utils/appError");

const validate = (schema) => {
  return async (req, res, next) => {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      throw new AppError("Invalid request body.", 400);
    }

    const validatedBody = await schema.validate(req.body, {
      abortEarly: true,
    });

    req.body = validatedBody;

    next();
  };
};

module.exports = { validate };
