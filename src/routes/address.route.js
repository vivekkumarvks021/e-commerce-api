const express = require("express");

const { allowedUsers } = require("../middlewares/allowedUsers.middleware");

const { validate } = require("../middlewares/validation.middleware");

const {
  createAddressSchema,
  updateAddressSchema,
} = require("../validators/address.validator");

const {
  getMyAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
} = require("../controllers/address.controller");

const addressRouter = express.Router();

// Authentication And Authorization
addressRouter.use(allowedUsers("admin", "user"));

// Get Current User Addresses
addressRouter.get("/", getMyAddresses);

// Add Address
addressRouter.post("/", validate(createAddressSchema), addAddress);

// Update Address
addressRouter.put("/:addressId", validate(updateAddressSchema), updateAddress);

// Set Default Address
addressRouter.patch("/:addressId/default", setDefaultAddress);

// Delete Address
addressRouter.delete("/:addressId", deleteAddress);

module.exports = {
  addressRouter,
};
