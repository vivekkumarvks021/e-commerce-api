const express = require("express");

const { allowedUsers } = require("../middlewares/allowedUsers.middleware");

const {
  getDashboardAnalytics,
} = require("../controllers/dashboard.controller");

const dashboardRouter = express.Router();

// Admin Dashboard Analytics
dashboardRouter.get("/", allowedUsers("admin"), getDashboardAnalytics);

module.exports = {
  dashboardRouter,
};
