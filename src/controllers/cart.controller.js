const cartService = require("../services/cart.service");

// Get Current User Cart
const getMyCart = async (req, res) => {
  const cart = await cartService.getMyCart(req.user.userId);

  return res.json({
    success: true,
    cart,
  });
};

// Create Or Update Current User Cart
const saveMyCart = async (req, res) => {
  const cart = await cartService.saveMyCart(req.user.userId, req.body);

  return res.json({
    success: true,
    message: "Cart saved successfully.",
    cart,
  });
};

module.exports = {
  getMyCart,
  saveMyCart,
};
