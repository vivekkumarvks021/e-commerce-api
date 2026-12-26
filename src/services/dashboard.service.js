const Order = require("../models/order.model");

const Product = require("../models/product.model");

const { ORDER_STATUSES } = require("../constants/order.constants");

const { formatAdminOrderListItem } = require("../utils/order.mapper");

const TIME_ZONE = "Asia/Kolkata";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

// Format Date
const formatDate = (date) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

// Get Last 7 Days Date Range
const getDateRange = () => {
  const today = formatDate(new Date());

  const todayStart = new Date(`${today}T00:00:00+05:30`);

  return {
    startDate: new Date(todayStart.getTime() - 6 * DAY_IN_MS),

    endDate: new Date(todayStart.getTime() + DAY_IN_MS),
  };
};

// Get Dashboard Analytics
const getDashboardAnalytics = async () => {
  const { startDate, endDate } = getDateRange();

  const paidOrderCondition = {
    $and: [
      { $eq: ["$status", "DELIVERED"] },
      { $eq: ["$paymentStatus", "PAID"] },
    ],
  };

  const [
    summaryResult,
    statusResult,
    customerResult,
    totalProducts,
    dailyRevenueResult,
    recentOrders,
  ] = await Promise.all([
    // Order Summary
    Order.aggregate([
      {
        $group: {
          _id: null,

          totalOrders: {
            $sum: 1,
          },

          totalRevenueInPaise: {
            $sum: {
              $cond: [paidOrderCondition, "$totalInPaise", 0],
            },
          },

          paidOrders: {
            $sum: {
              $cond: [paidOrderCondition, 1, 0],
            },
          },

          pendingCollectionInPaise: {
            $sum: {
              $cond: [
                {
                  $and: [
                    {
                      $eq: ["$status", "DELIVERED"],
                    },
                    {
                      $eq: ["$paymentMethod", "COD"],
                    },
                    {
                      $eq: ["$paymentStatus", "PENDING"],
                    },
                  ],
                },
                "$totalInPaise",
                0,
              ],
            },
          },
        },
      },
    ]),

    // Order Status Distribution
    Order.aggregate([
      {
        $group: {
          _id: "$status",

          count: {
            $sum: 1,
          },
        },
      },
    ]),

    // Unique Customers With Orders
    Order.aggregate([
      {
        $group: {
          _id: "$userId",
        },
      },
      {
        $count: "totalCustomers",
      },
    ]),

    // Total Products
    Product.countDocuments(),

    // Last 7 Days Revenue
    Order.aggregate([
      {
        $match: {
          status: "DELIVERED",

          paymentStatus: "PAID",

          paymentConfirmedAt: {
            $gte: startDate,
            $lt: endDate,
          },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",

              date: "$paymentConfirmedAt",

              timezone: TIME_ZONE,
            },
          },

          revenueInPaise: {
            $sum: "$totalInPaise",
          },

          orderCount: {
            $sum: 1,
          },
        },
      },
      {
        $sort: {
          _id: 1,
        },
      },
    ]),

    // Latest 5 Orders
    Order.find()
      .select(
        "orderId userId shippingAddress.fullName totalInPaise status paymentMethod paymentStatus createdAt -_id",
      )
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .limit(5)
      .lean(),
  ]);

  // Handle Empty Database
  const summary = summaryResult[0] || {
    totalOrders: 0,
    totalRevenueInPaise: 0,
    paidOrders: 0,
    pendingCollectionInPaise: 0,
  };

  // Order Status Map
  const statusMap = new Map(statusResult.map((item) => [item._id, item.count]));

  // Prepare Order Status Distribution
  const ordersByStatus = ORDER_STATUSES.map((status) => ({
    status,

    count: statusMap.get(status) || 0,
  }));

  // Daily Revenue Map
  const revenueMap = new Map(
    dailyRevenueResult.map((item) => [item._id, item]),
  );

  // Include Days With Zero Revenue
  const dailyRevenue = Array.from({ length: 7 }, (_, index) => {
    const date = formatDate(new Date(startDate.getTime() + index * DAY_IN_MS));

    const revenue = revenueMap.get(date);

    return {
      date,

      revenueInPaise: revenue?.revenueInPaise || 0,

      orderCount: revenue?.orderCount || 0,
    };
  });

  return {
    summary: {
      totalOrders: summary.totalOrders,

      totalRevenueInPaise: summary.totalRevenueInPaise,

      totalProducts,

      totalCustomers: customerResult[0]?.totalCustomers || 0,

      paidOrders: summary.paidOrders,

      pendingCollectionInPaise: summary.pendingCollectionInPaise,

      deliveredOrders: statusMap.get("DELIVERED") || 0,

      cancelledOrders: statusMap.get("CANCELLED") || 0,
    },

    ordersByStatus,

    dailyRevenue,

    recentOrders: recentOrders.map(formatAdminOrderListItem),
  };
};

module.exports = {
  getDashboardAnalytics,
};
