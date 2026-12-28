const Yup = require("yup");

const AppError = require("../utils/appError");

const { PAYMENT_METHODS } = require("../constants/order.constants");

// Place Order Validation
const placeOrderSchema = Yup.object()
  .shape({
    checkoutRequestId: Yup.string().uuid().required(),

    paymentMethod: Yup.string().oneOf(PAYMENT_METHODS).required(),

    expectedTotalInPaise: Yup.number()
      .integer()
      .min(0)
      .max(Number.MAX_SAFE_INTEGER)
      .required(),

    // Optional Coupon Code
    couponCode: Yup.string()
      .max(50)
      .optional()
      .test(
        "valid-coupon-code",
        "Invalid coupon code.",
        (value) =>
          value === undefined ||
          (typeof value === "string" &&
            /^[A-Za-z0-9_-]{3,30}$/.test(value.trim())),
      ),

    expectedProducts: Yup.array()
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
      .min(1)
      .max(100)
      .required()
      .test(
        "unique-products",
        "Duplicate products are not allowed.",
        (products) =>
          !products ||
          new Set(products.map((item) => item?.productId)).size ===
            products.length,
      ),

    shippingAddress: Yup.object()
      .shape({
        fullName: Yup.string().trim().min(2).required(),

        mobile: Yup.string()
          .matches(/^[6-9]\d{9}$/)
          .required(),

        addressLine1: Yup.string().trim().min(5).required(),

        addressLine2: Yup.string().trim().optional(),

        city: Yup.string().trim().required(),

        state: Yup.string().trim().required(),

        pinCode: Yup.string()
          .matches(/^[1-9]\d{5}$/)
          .required(),

        country: Yup.string().oneOf(["India"]).required(),
      })
      .required(),
  })
  .required()
  .strict();

// Validate Shipment Details
const validateShipmentDetails = (shipment) => {
  if (!shipment || typeof shipment !== "object" || Array.isArray(shipment)) {
    throw new AppError("Shipment details are required.", 400);
  }

  const { courierName, trackingNumber, estimatedDeliveryDate } = shipment;

  if (
    typeof courierName !== "string" ||
    courierName.trim().length < 2 ||
    courierName.trim().length > 100
  ) {
    throw new AppError("Valid courier name is required.", 400);
  }

  if (
    typeof trackingNumber !== "string" ||
    !trackingNumber.trim() ||
    trackingNumber.trim().length > 150
  ) {
    throw new AppError("Valid tracking number is required.", 400);
  }

  if (
    typeof estimatedDeliveryDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(estimatedDeliveryDate)
  ) {
    throw new AppError("Valid estimated delivery date is required.", 400);
  }

  const deliveryDate = new Date(`${estimatedDeliveryDate}T00:00:00.000Z`);

  if (
    Number.isNaN(deliveryDate.getTime()) ||
    deliveryDate.toISOString().slice(0, 10) !== estimatedDeliveryDate
  ) {
    throw new AppError("Invalid estimated delivery date.", 400);
  }

  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  if (estimatedDeliveryDate < today) {
    throw new AppError("Estimated delivery date cannot be in the past.", 400);
  }

  return {
    courierName: courierName.trim(),

    trackingNumber: trackingNumber.trim(),

    estimatedDeliveryDate: deliveryDate,
  };
};

module.exports = {
  placeOrderSchema,
  validateShipmentDetails,
};
