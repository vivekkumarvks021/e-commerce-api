const Yup = require("yup");

// Update Current User Profile
const updateProfileSchema = Yup.object()
  .shape({
    name: Yup.string()
      .trim()
      .min(3, "Name must contain at least 3 characters.")
      .max(100, "Name cannot exceed 100 characters.")
      .optional(),

    mobile: Yup.string()
      .trim()
      .matches(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number.")
      .optional(),
  })
  .noUnknown(true, "Invalid profile update fields.")
  .test(
    "at-least-one-field",
    "Provide at least one field to update.",
    (value) =>
      value && (value.name !== undefined || value.mobile !== undefined),
  )
  .required()
  .strict();

// Change Current User Password
const changePasswordSchema = Yup.object()
  .shape({
    currentPassword: Yup.string()
      .max(1024)
      .required("Current password is required."),

    newPassword: Yup.string()
      .min(8, "Password must contain at least 8 characters.")
      .test(
        "bcrypt-password-length",
        "Password cannot exceed 72 bytes.",
        (value) =>
          typeof value !== "string" || Buffer.byteLength(value, "utf8") <= 72,
      )
      .test(
        "non-empty-password",
        "Password cannot contain only whitespace.",
        (value) => typeof value !== "string" || value.trim().length > 0,
      )
      .required("New password is required."),
  })
  .noUnknown(true, "Invalid password update fields.")
  .required()
  .strict();

module.exports = {
  updateProfileSchema,
  changePasswordSchema,
};
