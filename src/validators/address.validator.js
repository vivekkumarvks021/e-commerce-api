const Yup = require("yup");

const { ADDRESS_TYPES } = require("../constants/address.constants");

// Common Address Fields
const addressFields = {
  addressType: Yup.string()
    .oneOf(ADDRESS_TYPES, "Invalid address type.")
    .required(),

  fullName: Yup.string()
    .trim()
    .min(2)
    .max(100)
    .required("Full name is required."),

  mobile: Yup.string()
    .trim()
    .matches(/^[6-9]\d{9}$/, "Enter a valid mobile number.")
    .required(),

  addressLine1: Yup.string()
    .trim()
    .min(5)
    .max(200)
    .required("Address is required."),

  addressLine2: Yup.string().trim().max(200).optional(),

  city: Yup.string().trim().min(2).max(100).required("City is required."),

  state: Yup.string().trim().min(2).max(100).required("State is required."),

  pinCode: Yup.string()
    .trim()
    .matches(/^[1-9]\d{5}$/, "Enter a valid 6-digit PIN code.")
    .required(),

  country: Yup.string().oneOf(["India"]).optional(),
};

// Create Address Validation
const createAddressSchema = Yup.object()
  .shape({
    ...addressFields,

    isDefault: Yup.boolean().optional(),
  })
  .noUnknown(true, "Invalid address fields.")
  .required()
  .strict();

// Update Address Validation
const updateAddressSchema = Yup.object()
  .shape(addressFields)
  .noUnknown(true, "Invalid address fields.")
  .required()
  .strict();

module.exports = {
  createAddressSchema,
  updateAddressSchema,
};
