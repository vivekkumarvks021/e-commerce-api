const { ORDER_STATUS_TRANSITIONS } = require("../constants/order.constants");

const {
  getCourierTrackingUrl,
  isValidOrderStatus,
  canCustomerCancel,
  canConfirmPayment,
} = require("./order.utils");

// Format Status History
const formatStatusHistory = (order) => {
  const history = (order.statusHistory || []).map((item) => ({
    status: item.status,

    updatedAt: item.updatedAt,
  }));

  const hasPlacedStatus = history.some((item) => item.status === "PLACED");

  // Handle Legacy Orders
  if (!hasPlacedStatus && order.createdAt) {
    history.unshift({
      status: "PLACED",

      updatedAt: order.createdAt,
    });
  }

  return history;
};

// Format Shipment
const formatShipment = (shipment) => {
  if (!shipment) {
    return null;
  }

  return {
    courierName: shipment.courierName ?? null,

    trackingNumber: shipment.trackingNumber ?? null,

    trackingUrl: getCourierTrackingUrl(shipment.courierName),

    shippedAt: shipment.shippedAt ?? null,

    estimatedDeliveryDate: shipment.estimatedDeliveryDate ?? null,

    deliveredAt: shipment.deliveredAt ?? null,
  };
};

// Format Order Item Snapshot
const formatOrderItem = (item) => {
  const unitMrpInPaise = item.unitMrpInPaise ?? item.unitPriceInPaise;

  const mrpTotalInPaise = item.mrpTotalInPaise ?? item.totalInPaise;

  const productDiscountInPaise =
    item.productDiscountInPaise ?? mrpTotalInPaise - item.totalInPaise;

  return {
    productId: item.productId,

    title: item.title,

    productImage: item.productImage,

    quantity: item.quantity,

    unitPriceInPaise: item.unitPriceInPaise,

    unitMrpInPaise,

    totalInPaise: item.totalInPaise,

    mrpTotalInPaise,

    productDiscountInPaise,
  };
};

// Format Coupon Snapshot
const formatCoupon = (coupon) => {
  if (!coupon) {
    return null;
  }

  return {
    couponId: coupon.couponId,

    code: coupon.code,

    description: coupon.description ?? "",

    discountType: coupon.discountType,

    discountValue: coupon.discountValue,

    discountInPaise: coupon.discountInPaise,
  };
};

// Format Order Pricing
const formatOrderPricing = (order) => {
  // Fallback For Orders Created Before MRP Support
  const mrpSubtotalInPaise = order.mrpSubtotalInPaise ?? order.subtotalInPaise;

  const productDiscountInPaise =
    order.productDiscountInPaise ?? mrpSubtotalInPaise - order.subtotalInPaise;

  const couponDiscountInPaise =
    order.couponDiscountInPaise ?? order.coupon?.discountInPaise ?? 0;

  const totalSavingsInPaise =
    order.totalSavingsInPaise ?? productDiscountInPaise + couponDiscountInPaise;

  return {
    mrpSubtotalInPaise,

    subtotalInPaise: order.subtotalInPaise,

    productDiscountInPaise,

    couponDiscountInPaise,

    deliveryChargeInPaise: order.deliveryChargeInPaise ?? 0,

    totalInPaise: order.totalInPaise,

    totalSavingsInPaise,
  };
};

// Customer Order Response
const formatOrder = (order) => ({
  orderId: order.orderId,

  items: (order.items || []).map(formatOrderItem),

  shippingAddress: order.shippingAddress,

  ...formatOrderPricing(order),

  coupon: formatCoupon(order.coupon),

  status: order.status,

  paymentMethod: order.paymentMethod,

  paymentStatus: order.paymentStatus,

  paymentConfirmedAt: order.paymentConfirmedAt ?? null,

  createdAt: order.createdAt,

  statusHistory: formatStatusHistory(order),

  shipment: formatShipment(order.shipment),

  canCancel: canCustomerCancel(order),
});

// Admin Order Response
const formatAdminOrder = (order) => ({
  ...formatOrder(order),

  userId: order.userId,

  allowedNextStatuses: (
    ORDER_STATUS_TRANSITIONS.get(order.status) || []
  ).filter(isValidOrderStatus),

  canConfirmPayment: canConfirmPayment(order),

  paymentConfirmedBy: order.paymentConfirmedBy ?? null,
});

// Admin Order List Item
const formatAdminOrderListItem = (order) => ({
  orderId: order.orderId,

  userId: order.userId,

  customerName: order.shippingAddress?.fullName,

  totalInPaise: order.totalInPaise,

  status: order.status,

  paymentMethod: order.paymentMethod,

  paymentStatus: order.paymentStatus,

  createdAt: order.createdAt,
});

module.exports = {
  formatOrder,
  formatAdminOrder,
  formatAdminOrderListItem,
};
