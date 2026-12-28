const { randomUUID } = require("node:crypto");

const Address = require("../models/address.model");

const AppError = require("../utils/appError");

const { MAX_SAVED_ADDRESSES } = require("../constants/address.constants");

const MAX_UPDATE_RETRIES = 3;

// Validate User Identity
const validateUserId = (userId) => {
  if (!userId || typeof userId !== "string") {
    throw new AppError("User identity not found.", 401);
  }
};

// Normalize Address
const normalizeAddress = (payload) => ({
  addressType: payload.addressType,

  fullName: payload.fullName.trim(),

  mobile: payload.mobile.trim(),

  addressLine1: payload.addressLine1.trim(),

  addressLine2: payload.addressLine2?.trim() ?? "",

  city: payload.city.trim(),

  state: payload.state.trim(),

  pinCode: payload.pinCode.trim(),

  country: "India",
});

// Format Address Book Response
const formatAddressBook = (addressBook) => {
  const defaultAddressId = addressBook?.defaultAddressId ?? null;

  const addresses = (addressBook?.addresses ?? []).map((address) => ({
    addressId: address.addressId,

    addressType: address.addressType,

    fullName: address.fullName,

    mobile: address.mobile,

    addressLine1: address.addressLine1,

    addressLine2: address.addressLine2 ?? "",

    city: address.city,

    state: address.state,

    pinCode: address.pinCode,

    country: address.country,

    isDefault: address.addressId === defaultAddressId,
  }));

  return {
    addresses,

    defaultAddressId,
  };
};

// Find Address Within Current User Address Book
const findAddress = (addressBook, addressId) => {
  const address = addressBook.addresses.find(
    (item) => item.addressId === addressId,
  );

  if (!address) {
    throw new AppError("Address not found.", 404);
  }

  return address;
};

// Safely Update Address Book
const mutateAddressBook = async (
  userId,
  mutate,
  { createIfMissing = false } = {},
) => {
  validateUserId(userId);

  for (let attempt = 0; attempt < MAX_UPDATE_RETRIES; attempt++) {
    // Fetch Current Address Book
    const existingAddressBook = await Address.findOne({
      userId,
    });

    if (!existingAddressBook && !createIfMissing) {
      throw new AppError("Address not found.", 404);
    }

    const isNewAddressBook = !existingAddressBook;

    const addressBook =
      existingAddressBook ??
      new Address({
        userId,

        addresses: [],

        defaultAddressId: null,
      });

    // Apply Address Mutation
    const affectedAddressId = mutate(addressBook);

    try {
      // Optimistic Concurrency Protection
      await addressBook.save();

      const response = formatAddressBook(addressBook);

      const affectedAddress = response.addresses.find(
        (address) => address.addressId === affectedAddressId,
      );

      return {
        ...response,

        ...(affectedAddress ? { address: affectedAddress } : {}),
      };
    } catch (error) {
      const isVersionConflict = error.name === "VersionError";

      const isConcurrentCreation = isNewAddressBook && error.code === 11000;

      const shouldRetry = isVersionConflict || isConcurrentCreation;

      if (!shouldRetry) {
        throw error;
      }
    }
  }

  throw new AppError(
    "Address details have changed. Please refresh and try again.",
    409,
  );
};

// Get Current User Addresses
const getMyAddresses = async (userId) => {
  validateUserId(userId);

  const addressBook = await Address.findOne({
    userId,
  }).lean();

  return formatAddressBook(addressBook);
};

// Add Address
const addAddress = async (userId, payload) => {
  const addressId = `ADDR-${randomUUID()}`;

  const addressData = normalizeAddress(payload);

  return mutateAddressBook(
    userId,

    (addressBook) => {
      // Validate Address Limit
      if (addressBook.addresses.length >= MAX_SAVED_ADDRESSES) {
        throw new AppError(
          `You can save a maximum of ${MAX_SAVED_ADDRESSES} addresses.`,
          409,
        );
      }

      // Add New Address
      addressBook.addresses.push({
        addressId,

        ...addressData,
      });

      // First Address Or User Selected Default
      if (!addressBook.defaultAddressId || payload.isDefault === true) {
        addressBook.defaultAddressId = addressId;
      }

      return addressId;
    },

    {
      createIfMissing: true,
    },
  );
};

// Update Address
const updateAddress = async (userId, addressId, payload) => {
  const updateData = normalizeAddress(payload);

  return mutateAddressBook(
    userId,

    (addressBook) => {
      // Find Current User Address
      const address = findAddress(addressBook, addressId);

      // Update Address Fields
      address.set(updateData);

      return addressId;
    },
  );
};

// Delete Address
const deleteAddress = async (userId, addressId) => {
  return mutateAddressBook(
    userId,

    (addressBook) => {
      const index = addressBook.addresses.findIndex(
        (address) => address.addressId === addressId,
      );

      if (index === -1) {
        throw new AppError("Address not found.", 404);
      }

      // Remove Address
      addressBook.addresses.splice(index, 1);

      // Handle Default Address Deletion
      if (addressBook.defaultAddressId === addressId) {
        addressBook.defaultAddressId =
          addressBook.addresses[0]?.addressId ?? null;
      }

      return null;
    },
  );
};

// Set Default Address
const setDefaultAddress = async (userId, addressId) => {
  return mutateAddressBook(
    userId,

    (addressBook) => {
      // Verify Address Ownership
      findAddress(addressBook, addressId);

      // Update Default Address
      addressBook.defaultAddressId = addressId;

      return addressId;
    },
  );
};

module.exports = {
  getMyAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
};
