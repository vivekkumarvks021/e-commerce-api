const Yup = require("yup");

const cartSchema = Yup.object()
  .shape({
    products: Yup.array()
      .of(
        Yup.object()
          .shape({
            productId: Yup.string().required(),

            quantity: Yup.number()
              .integer()
              .min(1)
              .max(Number.MAX_SAFE_INTEGER)
              .required(),
          })
          .required(),
      )
      .required()
      .max(100)
      .test(
        "unique-products",
        "Duplicate products are not allowed.",
        (products) =>
          !products ||
          new Set(products.map((item) => item?.productId)).size ===
            products.length,
      ),
  })
  .required()
  .strict();

module.exports = {
  cartSchema,
};
