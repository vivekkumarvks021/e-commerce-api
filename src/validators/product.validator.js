const Yup = require("yup");

const productSchema = Yup.object().shape({
  title: Yup.string().trim().min(3).required(),

  price: Yup.string()
    .trim()
    .matches(/^\d+(\.\d{1,2})?$/, "Enter a valid price")
    .required(),

  description: Yup.string().trim().required(),

  category: Yup.string().trim().required(),
});

module.exports = {
  productSchema,
};
