const addressService = require("../services/address.service");

// Get Current User Addresses
const getMyAddresses = async (req, res) => {
  const result = await addressService.getMyAddresses(req.user.userId);

  return res.json({
    success: true,

    ...result,
  });
};

// Add Address
const addAddress = async (req, res) => {
  const result = await addressService.addAddress(
    req.user.userId,

    req.body,
  );

  return res.status(201).json({
    success: true,

    message: "Address added successfully.",

    ...result,
  });
};

// Update Address
const updateAddress = async (req, res) => {
  const { addressId } = req.params;

  const result = await addressService.updateAddress(
    req.user.userId,

    addressId,

    req.body,
  );

  return res.json({
    success: true,

    message: "Address updated successfully.",

    ...result,
  });
};

// Delete Address
const deleteAddress = async (req, res) => {
  const { addressId } = req.params;

  const result = await addressService.deleteAddress(
    req.user.userId,

    addressId,
  );

  return res.json({
    success: true,

    message: "Address deleted successfully.",

    ...result,
  });
};

// Set Default Address
const setDefaultAddress = async (req, res) => {
  const { addressId } = req.params;

  const result = await addressService.setDefaultAddress(
    req.user.userId,

    addressId,
  );

  return res.json({
    success: true,

    message: "Default address updated successfully.",

    ...result,
  });
};

module.exports = {
  getMyAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
};
