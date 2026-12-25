const getMe = (req, res) => {
  return res.json({
    success: true,
    user: req.user,
  });
};

module.exports = { getMe };
