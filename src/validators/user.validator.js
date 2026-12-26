const Yup = require("yup");

// Update User Validation
const updateUserSchema = Yup.object()
  .shape({
    name: Yup.string().min(3).optional(),

    email: Yup.string().email().min(1).optional(),

    mobile: Yup.string().min(1).optional(),

    password: Yup.string().min(1).optional(),

    currentPassword: Yup.string().optional(),
  })
  .test(
    "has-update-fields",
    "At least one field is required to update.",
    (value) =>
      !!value &&
      ["name", "email", "mobile", "password"].some(
        (field) => value[field] !== undefined,
      ),
  );

module.exports = { updateUserSchema };
