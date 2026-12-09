import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { pool } from "./db/pool";
import { ApiError, asyncRoute } from "./http/errors";
import { renameCategory } from "./db/catalog-seed";
import { escapeLikeLiteral } from "./search";
import {
  createSessionToken, hashSessionToken, requireAdmin, requireAuth, requireCustomer,
  SESSION_COOKIE, SESSION_DURATION_MS, sessionCookieOptions,
} from "./http/security";
import {
  cartQuantitySchema, categoryCreateSchema, categoryPatchSchema, checkoutSchema,
  isAllowedStatusTransition, loginSchema, ORDER_STATUSES, orderStatusSchema,
  phoneSchema, productCreateSchema, productPatchSchema,
  registerSchema, slugify,
} from "./validation";

export const apiRouter = Router();

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many authentication attempts. Try again later." } },
});

function data(res: Response, value: unknown, status = 200): void {
  res.status(status).json({ data: value });
}

function ensureUuid(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid resource identifier.", { id: "Invalid identifier." });
  }
  return value;
}

function integerQuery(value: unknown, fallback: number, maximum: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) throw new ApiError(400, "VALIDATION_ERROR", "Invalid pagination query.");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximum) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid pagination query.");
  }
  return parsed;
}

function decimalToCents(value: string): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
}

function centsToDecimal(value: bigint): string {
  return `${value / 100n}.${(value % 100n).toString().padStart(2, "0")}`;
}

const selectableOrderColumns = `
  o.id, o.user_id AS "userId", o.status, o.recipient_name AS "recipientName",
  o.recipient_phone AS "recipientPhone", o.recipient_state AS "recipientState",
  o.recipient_postal_code AS "recipientPostalCode", o.total::text AS total,
  o.created_at AS "createdAt", o.updated_at AS "updatedAt"`;

async function loadOrder(orderId: string): Promise<Record<string, unknown> | undefined> {
  const result = await pool.query(
    `SELECT ${selectableOrderColumns} FROM orders o WHERE o.id = $1`, [orderId],
  );
  if (!result.rows[0]) return undefined;
  const order = result.rows[0] as Record<string, unknown>;
  const items = await pool.query(
    `SELECT product_id AS "productId", product_name AS name, unit_price::text AS price,
            quantity, line_total::text AS "lineTotal"
       FROM order_items WHERE order_id = $1 ORDER BY id`,
    [orderId],
  );
  return {
    id: order.id,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    recipient: {
      name: order.recipientName,
      phone: order.recipientPhone,
      state: order.recipientState,
      postalCode: order.recipientPostalCode,
    },
    items: items.rows,
    total: order.total,
  };
}

// Account and session routes
apiRouter.post("/auth/register", authRateLimit, asyncRoute(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const result = await pool.query(
    `INSERT INTO users (name, email, phone, password_hash, role)
     VALUES ($1, $2, $3, $4, 'customer')
     RETURNING id, name, email, phone, role`,
    [input.name, input.email, input.phone, passwordHash],
  );
  data(res, result.rows[0], 201);
}));

apiRouter.post("/auth/login", authRateLimit, asyncRoute(async (req, res) => {
  const input = loginSchema.parse(req.body);
  let identifier = input.identifier.toLowerCase();
  if (!identifier.includes("@")) {
    try {
      identifier = phoneSchema.parse(input.identifier);
    } catch {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid identifier or password.");
    }
  }
  const result = await pool.query(
    `SELECT id, name, email, phone, role, password_hash
       FROM users WHERE email = $1 OR phone = $1 LIMIT 1`,
    [identifier],
  );
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid identifier or password.");
  }
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  await pool.query("DELETE FROM sessions WHERE expires_at <= now()");
  await pool.query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
    [hashSessionToken(token), user.id, expiresAt],
  );
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
  data(res, { user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role } });
}));

apiRouter.post("/auth/logout", requireAuth, asyncRoute(async (req, res) => {
  const token = req.cookies?.[SESSION_COOKIE] as string;
  await pool.query("DELETE FROM sessions WHERE token_hash = $1", [hashSessionToken(token)]);
  res.clearCookie(SESSION_COOKIE, { ...sessionCookieOptions(), maxAge: undefined });
  res.status(204).end();
}));

apiRouter.get("/auth/me", requireAuth, (req, res, next) => {
  const user = req.authUser;
  if (!user) {
    next(new ApiError(401, "UNAUTHENTICATED", "Authentication is required."));
    return;
  }
  data(res, user);
});

// Public catalog
apiRouter.get("/categories", asyncRoute(async (_req, res) => {
  const result = await pool.query("SELECT id, name, slug FROM categories ORDER BY name ASC, id ASC");
  data(res, result.rows);
}));

apiRouter.get("/products", asyncRoute(async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (req.query.q !== undefined && (typeof req.query.q !== "string" || q.length > 100)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid search query.", { q: "Search query must be at most 100 characters." });
  }
  const categoryId = req.query.categoryId === undefined ? undefined : ensureUuid(String(req.query.categoryId));
  const sort = req.query.sort === undefined ? undefined : String(req.query.sort);
  if (sort && sort !== "price_asc" && sort !== "price_desc") {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid product sort.", { sort: "Use price_asc or price_desc." });
  }
  const orderBy = sort === "price_asc" ? "p.price ASC, p.id ASC" : sort === "price_desc" ? "p.price DESC, p.id ASC" : "p.name ASC, p.id ASC";
  const searchTerm = escapeLikeLiteral(q);
  const result = await pool.query(
    `SELECT p.id, p.category_id AS "categoryId", p.name, p.description, p.price::text AS price
       FROM products p
      WHERE p.active = TRUE
        AND ($1::text = '' OR p.name ILIKE ('%' || $1 || '%') ESCAPE chr(92))
        AND ($2::uuid IS NULL OR p.category_id = $2)
      ORDER BY ${orderBy}`,
    [searchTerm, categoryId ?? null],
  );
  data(res, result.rows);
}));

apiRouter.get("/products/:productId", asyncRoute(async (req, res) => {
  const productId = ensureUuid(req.params.productId);
  const result = await pool.query(
    `SELECT id, category_id AS "categoryId", name, description, price::text AS price
       FROM products WHERE id = $1 AND active = TRUE`,
    [productId],
  );
  if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Product not found.");
  data(res, result.rows[0]);
}));

// Customer cart and wishlist
apiRouter.get("/cart", requireAuth, requireCustomer, asyncRoute(async (req, res) => {
  const items = await pool.query(
    `SELECT ci.product_id AS "productId", p.name, p.price::text AS price, ci.quantity,
            (p.price * ci.quantity)::text AS "lineTotal", p.active AS "isAvailable"
       FROM cart_items ci JOIN products p ON p.id = ci.product_id
      WHERE ci.user_id = $1 ORDER BY p.name, p.id`,
    [req.authUser!.id],
  );
  const totalCents = items.rows.reduce((sum: bigint, item: { price: string; quantity: number; isAvailable: boolean }) => {
    return sum + (item.isAvailable ? decimalToCents(item.price) * BigInt(item.quantity) : 0n);
  }, 0n);
  data(res, { items: items.rows, total: centsToDecimal(totalCents) });
}));

apiRouter.put("/cart/items/:productId", requireAuth, requireCustomer, asyncRoute(async (req, res) => {
  const productId = ensureUuid(req.params.productId);
  const { quantity } = cartQuantitySchema.parse(req.body);
  const product = await pool.query("SELECT id FROM products WHERE id = $1 AND active = TRUE", [productId]);
  if (!product.rows[0]) throw new ApiError(404, "NOT_FOUND", "Available product not found.");
  await pool.query(
    `INSERT INTO cart_items (user_id, product_id, quantity) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, product_id)
     DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = now()`,
    [req.authUser!.id, productId, quantity],
  );
  const items = await pool.query(
    `SELECT ci.product_id AS "productId", p.name, p.price::text AS price, ci.quantity,
            (p.price * ci.quantity)::text AS "lineTotal", p.active AS "isAvailable"
       FROM cart_items ci JOIN products p ON p.id = ci.product_id
      WHERE ci.user_id = $1 ORDER BY p.name, p.id`,
    [req.authUser!.id],
  );
  const totalCents = items.rows.reduce((sum: bigint, item: { price: string; quantity: number; isAvailable: boolean }) =>
    sum + (item.isAvailable ? decimalToCents(item.price) * BigInt(item.quantity) : 0n), 0n);
  data(res, { items: items.rows, total: centsToDecimal(totalCents) });
}));

apiRouter.delete("/cart/items/:productId", requireAuth, requireCustomer, asyncRoute(async (req, res) => {
  const productId = ensureUuid(req.params.productId);
  await pool.query("DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2", [req.authUser!.id, productId]);
  res.status(204).end();
}));

apiRouter.get("/wishlist", requireAuth, requireCustomer, asyncRoute(async (req, res) => {
  const result = await pool.query(
    `SELECT wi.product_id AS "productId", p.name, p.price::text AS price, p.category_id AS "categoryId"
       FROM wishlist_items wi JOIN products p ON p.id = wi.product_id
      WHERE wi.user_id = $1 ORDER BY p.name, p.id`,
    [req.authUser!.id],
  );
  data(res, result.rows);
}));

apiRouter.put("/wishlist/items/:productId", requireAuth, requireCustomer, asyncRoute(async (req, res) => {
  const productId = ensureUuid(req.params.productId);
  const product = await pool.query("SELECT id FROM products WHERE id = $1 AND active = TRUE", [productId]);
  if (!product.rows[0]) throw new ApiError(404, "NOT_FOUND", "Available product not found.");
  await pool.query(
    "INSERT INTO wishlist_items (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [req.authUser!.id, productId],
  );
  res.status(204).end();
}));

apiRouter.delete("/wishlist/items/:productId", requireAuth, requireCustomer, asyncRoute(async (req, res) => {
  const productId = ensureUuid(req.params.productId);
  await pool.query("DELETE FROM wishlist_items WHERE user_id = $1 AND product_id = $2", [req.authUser!.id, productId]);
  res.status(204).end();
}));

// Customer checkout and order reads
apiRouter.post("/orders", requireAuth, requireCustomer, asyncRoute(async (req, res) => {
  const { recipient } = checkoutSchema.parse(req.body);
  const client = await pool.connect();
  let orderId: string;
  try {
    await client.query("BEGIN");
    const cart = await client.query(
      `SELECT ci.product_id AS "productId", ci.quantity, p.name, p.price::text AS price, p.active
         FROM cart_items ci JOIN products p ON p.id = ci.product_id
        WHERE ci.user_id = $1 FOR UPDATE OF ci, p`,
      [req.authUser!.id],
    );
    if (!cart.rows.length) throw new ApiError(422, "EMPTY_CART", "Cannot check out an empty cart.");
    const unavailable = cart.rows.some((item: { active: boolean }) => !item.active);
    if (unavailable) throw new ApiError(409, "PRODUCT_UNAVAILABLE", "The cart contains an unavailable product.");
    const total = cart.rows.reduce((sum: bigint, item: { price: string; quantity: number }) =>
      sum + decimalToCents(item.price) * BigInt(item.quantity), 0n);
    const orderResult = await client.query(
      `INSERT INTO orders (user_id, status, recipient_name, recipient_phone, recipient_state, recipient_postal_code, total)
       VALUES ($1, 'pending', $2, $3, $4, $5, $6)
       RETURNING id`,
      [req.authUser!.id, recipient.name, recipient.phone, recipient.state, recipient.postalCode, centsToDecimal(total)],
    );
    orderId = orderResult.rows[0].id as string;
    for (const item of cart.rows as Array<{ productId: string; quantity: number; name: string; price: string }>) {
      const lineTotal = decimalToCents(item.price) * BigInt(item.quantity);
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity, line_total)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, item.productId, item.name, item.price, item.quantity, centsToDecimal(lineTotal)],
      );
    }
    const checkedOutProductIds = (cart.rows as Array<{ productId: string }>).map((item) => item.productId);
    await client.query(
      "DELETE FROM cart_items WHERE user_id = $1 AND product_id = ANY($2::uuid[])",
      [req.authUser!.id, checkedOutProductIds],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  const order = await loadOrder(orderId);
  data(res, order, 201);
}));

apiRouter.get("/orders", requireAuth, requireCustomer, asyncRoute(async (req, res) => {
  const limit = integerQuery(req.query.limit, 50, 100);
  const offset = integerQuery(req.query.offset, 0, 100_000);
  const result = await pool.query(
    `SELECT ${selectableOrderColumns} FROM orders o
      WHERE o.user_id = $1 ORDER BY o.created_at DESC, o.id DESC LIMIT $2 OFFSET $3`,
    [req.authUser!.id, limit, offset],
  );
  data(res, result.rows.map((order: Record<string, unknown>) => ({
    id: order.id, status: order.status, createdAt: order.createdAt, updatedAt: order.updatedAt, total: order.total,
  })), 200);
}));

apiRouter.get("/orders/:orderId", requireAuth, requireCustomer, asyncRoute(async (req, res) => {
  const orderId = ensureUuid(req.params.orderId);
  const ownership = await pool.query("SELECT id FROM orders WHERE id = $1 AND user_id = $2", [orderId, req.authUser!.id]);
  if (!ownership.rows[0]) throw new ApiError(404, "NOT_FOUND", "Order not found.");
  const order = await loadOrder(orderId);
  data(res, order);
}));

// Admin product and category operations
apiRouter.get("/admin/products", requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (q.length > 100) throw new ApiError(400, "VALIDATION_ERROR", "Search query is too long.");
  const searchTerm = escapeLikeLiteral(q);
  const categoryId = req.query.categoryId === undefined ? undefined : ensureUuid(String(req.query.categoryId));
  const result = await pool.query(
    `SELECT p.id, p.category_id AS "categoryId", p.name, p.slug, p.description,
            p.price::text AS price, p.active, p.created_at AS "createdAt", p.updated_at AS "updatedAt"
       FROM products p
      WHERE ($1::text = '' OR p.name ILIKE ('%' || $1 || '%') ESCAPE chr(92))
        AND ($2::uuid IS NULL OR p.category_id = $2)
      ORDER BY p.name, p.id`,
    [searchTerm, categoryId ?? null],
  );
  data(res, result.rows);
}));

apiRouter.post("/admin/products", requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const input = productCreateSchema.parse(req.body);
  const slug = `${slugify(input.name)}-${randomUUID().slice(0, 8)}`;
  const result = await pool.query(
    `INSERT INTO products (category_id, slug, name, description, price)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, category_id AS "categoryId", name, description, price::text AS price,
               active, created_at AS "createdAt", updated_at AS "updatedAt"`,
    [input.categoryId, slug, input.name, input.description ?? null, input.price.toFixed(2)],
  );
  data(res, result.rows[0], 201);
}));

apiRouter.patch("/admin/products/:productId", requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const productId = ensureUuid(req.params.productId);
  const input = productPatchSchema.parse(req.body);
  const values: unknown[] = [];
  const set: string[] = [];
  const columns: Record<string, string> = { name: "name", categoryId: "category_id", description: "description", price: "price" };
  for (const [key, column] of Object.entries(columns)) {
    if (!Object.prototype.hasOwnProperty.call(input, key)) continue;
    values.push(key === "price" ? (input.price as number).toFixed(2) : input[key as keyof typeof input]);
    set.push(`${column} = $${values.length}`);
  }
  set.push("updated_at = now()");
  values.push(productId);
  const result = await pool.query(
    `UPDATE products SET ${set.join(", ")} WHERE id = $${values.length}
     RETURNING id, category_id AS "categoryId", name, description, price::text AS price,
               active, created_at AS "createdAt", updated_at AS "updatedAt"`,
    values,
  );
  if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Product not found.");
  data(res, result.rows[0]);
}));

apiRouter.get("/admin/categories", requireAuth, requireAdmin, asyncRoute(async (_req, res) => {
  const result = await pool.query("SELECT id, name, slug FROM categories ORDER BY name, id");
  data(res, result.rows);
}));

apiRouter.post("/admin/categories", requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const input = categoryCreateSchema.parse(req.body);
  const result = await pool.query(
    `INSERT INTO categories (name, slug) VALUES ($1, $2)
     RETURNING id, name, slug, created_at AS "createdAt", updated_at AS "updatedAt"`,
    [input.name, slugify(input.name)],
  );
  data(res, result.rows[0], 201);
}));

apiRouter.patch("/admin/categories/:categoryId", requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const categoryId = ensureUuid(req.params.categoryId);
  const input = categoryPatchSchema.parse(req.body);
  const result = await renameCategory(
    { query: (text, values) => pool.query(text, values) },
    categoryId,
    input.name,
  );
  if (!result.rows[0]) throw new ApiError(404, "NOT_FOUND", "Category not found.");
  data(res, result.rows[0]);
}));

// Admin order status operations
apiRouter.get("/admin/orders", requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const limit = integerQuery(req.query.limit, 50, 100);
  const offset = integerQuery(req.query.offset, 0, 100_000);
  const status = req.query.status === undefined ? undefined : String(req.query.status);
  if (status && !(ORDER_STATUSES as readonly string[]).includes(status)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid order status filter.", { status: "Unsupported status." });
  }
  const result = await pool.query(
    `SELECT ${selectableOrderColumns}, u.name AS "customerName", u.email AS "customerEmail"
       FROM orders o JOIN users u ON u.id = o.user_id
      WHERE ($1::text IS NULL OR o.status = $1)
      ORDER BY o.created_at DESC, o.id DESC LIMIT $2 OFFSET $3`,
    [status ?? null, limit, offset],
  );
  data(res, result.rows);
}));

apiRouter.get("/admin/orders/:orderId", requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const orderId = ensureUuid(req.params.orderId);
  const order = await loadOrder(orderId);
  if (!order) throw new ApiError(404, "NOT_FOUND", "Order not found.");
  const customer = await pool.query(
    "SELECT id AS \"customerId\", name AS \"customerName\", email AS \"customerEmail\" FROM users WHERE id = (SELECT user_id FROM orders WHERE id = $1)",
    [orderId],
  );
  data(res, { ...order, customer: customer.rows[0] });
}));

apiRouter.patch("/admin/orders/:orderId/status", requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const orderId = ensureUuid(req.params.orderId);
  const { status } = orderStatusSchema.parse(req.body);
  const client = await pool.connect();
  let currentStatus: typeof ORDER_STATUSES[number] | undefined;
  try {
    await client.query("BEGIN");
    const current = await client.query("SELECT status FROM orders WHERE id = $1 FOR UPDATE", [orderId]);
    if (!current.rows[0]) throw new ApiError(404, "NOT_FOUND", "Order not found.");
    currentStatus = current.rows[0].status as typeof ORDER_STATUSES[number];
    if (!isAllowedStatusTransition(currentStatus, status)) {
      throw new ApiError(422, "INVALID_STATUS_TRANSITION", `Status cannot change from ${currentStatus} to ${status}.`);
    }
    await client.query("UPDATE orders SET status = $1, updated_at = now() WHERE id = $2", [status, orderId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  data(res, await loadOrder(orderId));
}));

