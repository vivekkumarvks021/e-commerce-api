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

// Customer Order Response
const formatOrder = (order) => ({
  orderId: order.orderId,

  items: order.items,

  shippingAddress: order.shippingAddress,

  subtotalInPaise: order.subtotalInPaise,

  deliveryChargeInPaise: order.deliveryChargeInPaise,

  totalInPaise: order.totalInPaise,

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
