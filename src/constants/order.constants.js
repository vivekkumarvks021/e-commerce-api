const ORDER_STATUSES = [
  "PLACED",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
];

const PAYMENT_METHODS = ["COD"];

const PAYMENT_STATUSES = ["PENDING", "PAID", "CANCELLED"];

const ORDER_STATUS_TRANSITIONS = new Map([
  ["PLACED", ["CONFIRMED", "CANCELLED"]],

  ["CONFIRMED", ["PROCESSING", "CANCELLED"]],

  ["PROCESSING", ["SHIPPED", "CANCELLED"]],

  ["SHIPPED", ["OUT_FOR_DELIVERY", "DELIVERED"]],

  ["OUT_FOR_DELIVERY", ["DELIVERED"]],

  ["DELIVERED", []],

  ["CANCELLED", []],
]);

const COURIER_TRACKING_URLS = new Map([
  ["delhivery", "https://www.delhivery.com/tracking"],

  ["dtdc", "https://www.dtdc.com/track-your-shipment/"],
]);

module.exports = {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  ORDER_STATUS_TRANSITIONS,
  COURIER_TRACKING_URLS,
};
