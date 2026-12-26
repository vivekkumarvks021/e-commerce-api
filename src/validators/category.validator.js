const Yup = require("yup");

const categorySchema = Yup.object().shape({
  categoryName: Yup.string().trim().min(2).max(80).required(),
});

module.exports = {
  categorySchema,
};
