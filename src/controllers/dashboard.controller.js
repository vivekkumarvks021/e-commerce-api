const dashboardService = require("../services/dashboard.service");

const getDashboardAnalytics = async (req, res) => {
  const dashboard = await dashboardService.getDashboardAnalytics();

  return res.json({
    success: true,
    dashboard,
  });
};

module.exports = {
  getDashboardAnalytics,
};
