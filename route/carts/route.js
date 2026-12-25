const express = require("express");

const router = express.Router();

const validate = require("../../middleware/validation");

const asyncMiddleware = require("../../middleware/asyncMiddleware");

const { cartSchema, getMyCart, saveMyCart } = require("./cart");

router.get("/me", asyncMiddleware(getMyCart));

router.put("/me", validate(cartSchema), asyncMiddleware(saveMyCart));

module.exports = router;
