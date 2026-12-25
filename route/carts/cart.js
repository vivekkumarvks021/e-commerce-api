const Yup = require("yup");
const { randomUUID } = require("crypto");

const dbCart = require("../../models/cart");
const dbProducts = require("../../models/product");

// Request Validation
const cartSchema = Yup.object()
  .shape({
    products: Yup.array()
      .of(
        Yup.object().shape({
          productId: Yup.string().required(),

          quantity: Yup.number().integer().min(1).required(),
        }),
      )
      .required()
      .max(100)
      .test(
        "unique-products",
        "Duplicate products are not allowed.",
        (products) =>
          !products ||
          new Set(products.map((item) => item?.productId)).size ===
            products.length,
      ),
  })
  .strict();

// Fetch Product Details
const getProductMap = async (productIds) => {
  const products = await dbProducts
    .find({
      productId: {
        $in: productIds,
      },
    })
    .select("productId title price description category productImage -_id")
    .lean();

  return new Map(products.map((product) => [product.productId, product]));
};

// Format Cart Response
const formatCart = (cart, productMap) => {
  const items = [];
  const unavailableProductIds = [];

  for (const item of cart.products) {
    const product = productMap.get(item.productId);

    if (!product) {
      unavailableProductIds.push(item.productId);
      continue;
    }

    items.push({
      product,
      quantity: Number(item.quantity),
    });
  }

  return {
    cartId: cart.cartId,
    items,
    unavailableProductIds,
  };
};

// Get Current User Cart
const getMyCart = async (req, res) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "User identity not found.",
    });
  }

  const cart = await dbCart.findOne({ userId }).lean();

  if (!cart) {
    return res.json({
      success: true,
      cart: {
        cartId: null,
        items: [],
        unavailableProductIds: [],
      },
    });
  }

  const productIds = cart.products.map((item) => item.productId);

  const productMap = await getProductMap(productIds);

  return res.json({
    success: true,
    cart: formatCart(cart, productMap),
  });
};

// Create or Update Current User Cart
const saveMyCart = async (req, res) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "User identity not found.",
    });
  }

  const { products } = req.body;

  const productIds = products.map((item) => item.productId);

  const productMap = await getProductMap(productIds);

  // Validate Product Existence
  const unavailableProducts = productIds.filter(
    (productId) => !productMap.has(productId),
  );

  if (unavailableProducts.length > 0) {
    return res.status(409).json({
      success: false,
      message: "One or more products are unavailable.",
      unavailableProductIds: unavailableProducts,
    });
  }

  const cart = await dbCart.findOneAndUpdate(
    {
      userId,
    },
    {
      $set: {
        products: products.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
        date: new Date(),
      },

      $setOnInsert: {
        cartId: `CART-${randomUUID()}`,
        userId,
      },
    },
    {
      upsert: true,
      new: true,
      runValidators: true,
    },
  );

  return res.json({
    success: true,
    message: "Cart saved successfully.",
    cart: formatCart(cart, productMap),
  });
};

module.exports = {
  cartSchema,
  getMyCart,
  saveMyCart,
};
