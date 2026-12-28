const Yup = require("yup");

const reviewSchema = Yup.object()
  .shape({
    rating: Yup.number()
      .integer("Rating must be an integer.")
      .min(1, "Minimum rating is 1.")
      .max(5, "Maximum rating is 5.")
      .required("Rating is required."),

    comment: Yup.string()
      .max(1000, "Review cannot exceed 1000 characters.")
      .optional(),
  })
  .noUnknown(true, "Unknown review fields are not allowed.")
  .required()
  .strict();

module.exports = {
  reviewSchema,
};
