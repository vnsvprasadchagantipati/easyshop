# EasyShop backend

Node.js/TypeScript JSON API with PostgreSQL persistence. This is a standalone package under `backend/`; it does not change the root project setup.

## Requirements and setup

- Node.js 20 or newer and npm.
- PostgreSQL 13 or newer.
- A database and role with permission to create tables/indexes in that database.

From this directory:

1. Install dependencies: `npm install`.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL`, a random `SESSION_SECRET` (at least 32 characters), and the exact browser origin in `APP_ORIGIN`. Never commit `.env`.
3. Create the PostgreSQL database and user named in `DATABASE_URL`.
4. Apply schema migrations: `npm run db:migrate`.
5. Load the sample catalog: `npm run db:seed`. It is repeatable and inserts only missing sample categories/products; it does not reset or overwrite existing records. It finds seeded categories through their stable sample-product slugs, including categories renamed before this behavior was added.
6. Provision the first administrator using the explicit environment credentials in `.env`, then run `npm run admin:bootstrap`. The command refuses to overwrite an existing account. Remove the bootstrap password from the environment after it succeeds. There is no public admin registration endpoint and no shipped/default admin password.
7. Start locally with `npm run dev`, or build and run with `npm run build` then `npm start`.

Generate a secret rather than using the placeholder:

```text
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

For production, terminate TLS at the application/proxy, set `NODE_ENV=production`, configure `APP_ORIGIN`, and use a managed secret store. The session cookie is HTTP-only, `SameSite=Strict`, scoped to `/api/v1`, and Secure in production. Sessions are opaque random tokens stored only as keyed hashes in PostgreSQL and expire after seven days; logout revokes the current token. The frontend must send credentialed requests (`credentials: "include"`). CORS is restricted to the configured `APP_ORIGIN`; use a same-site frontend/API deployment or reverse proxy because the cookie intentionally uses strict same-site behavior. Mutating requests with an `Origin` header must match `APP_ORIGIN`.

If PostgreSQL requires TLS, set `DATABASE_SSL=true`; the pool verifies the server certificate. Migrations are tracked in `schema_migrations`. Run `npm run db:migrate` before starting a new deployment.

## API

All routes are prefixed with `/api/v1`. Success envelopes use `{ "data": ... }`; errors use `{ "error": { "code", "message", "fields?", "requestId?" } }`. Validation errors are consistently `422`, malformed JSON/query errors `400`, unauthenticated `401`, wrong role `403`, missing/not-owned resources `404`, conflicts `409`, and unexpected errors return a generic `500`. Every response has a request ID header. JSON request bodies are limited to 64 KiB.

| Method and route | Access | Behavior |
|---|---|---|
| `POST /auth/register` | Public | `{name,email,phone,password}`; creates customer only, `201`. Email is lowercased; phone is normalized; duplicate email/phone returns `409`. Password: 8–128 chars with uppercase, lowercase, and number. |
| `POST /auth/login` | Public | `{identifier,password}`; identifier can be normalized email or phone; invalid credentials share a generic `401`. Sets the session cookie. |
| `POST /auth/logout` | Authenticated | Revokes session and clears cookie; `204`. |
| `GET /auth/me` | Authenticated | Returns the current user without password/session details. |
| `GET /categories` | Public | Lists categories. |
| `GET /products?q=&categoryId=&sort=` | Public | Searches product names case-insensitively using literal substring matching (including `%` and `_`); optional category; sort is `price_asc` or `price_desc`. Stable deterministic default sort. |
| `GET /products/:productId` | Public | Gets an active product. |
| `GET /cart` | Customer | Reads the signed-in customer's cart; includes `isAvailable` on each line. Inactive existing lines remain visible and are excluded from the cart total. |
| `PUT /cart/items/:productId` | Customer | `{quantity}` sets quantity from 1 through 99. |
| `DELETE /cart/items/:productId` | Customer | Removes a line, idempotently; `204`. |
| `GET /wishlist` | Customer | Reads the signed-in customer's wishlist. |
| `PUT /wishlist/items/:productId` | Customer | Adds an active product idempotently; `204`. |
| `DELETE /wishlist/items/:productId` | Customer | Removes an item idempotently; `204`. |
| `POST /orders` | Customer | `{recipient:{name,phone,state,postalCode}}`; checks out server-side cart, snapshots line prices/names, clears cart transactionally, and returns `201`. Empty cart is `422`; unavailable item is `409`. No payment data or payment processing. |
| `GET /orders?limit=&offset=` | Customer | Lists only the current customer's orders. |
| `GET /orders/:orderId` | Customer | Gets an owned order; another customer's order is indistinguishable from missing (`404`). |
| `GET /admin/products?q=&categoryId=` | Admin | Lists products, including inactive items. |
| `POST /admin/products` | Admin | Adds `{name,categoryId,description?,price}`. |
| `PATCH /admin/products/:productId` | Admin | Edits a non-empty subset of name, category, description, and price. |
| `GET /admin/categories` | Admin | Lists categories. |
| `POST /admin/categories` | Admin | Adds `{name}`. |
| `PATCH /admin/categories/:categoryId` | Admin | Renames a category while preserving its stable slug. |
| `GET /admin/orders?status=&limit=&offset=` | Admin | Lists orders, optionally filtered by status. |
| `GET /admin/orders/:orderId` | Admin | Reads order, item snapshots, recipient snapshot, and customer display fields. |
| `PATCH /admin/orders/:orderId/status` | Admin | Sets a status subject to the transition policy below. |

Authorization and ownership always derive from the persisted server-side session, not from request-supplied role/customer IDs. Public registration has no role field. The `price`, `total`, and line monetary values are decimal strings with exactly two fractional digits to preserve precision. Currency is intentionally not returned or inferred because the requirements/contract leave currency undecided; amounts are demo values in unspecified catalog units. No tax, shipping, discount, stock, or payment calculations are made.

## Implementation assumptions / integration items

- **Demo order statuses (implementation assumption, not new product approval):** initial `pending`; allowed transitions are `pending → processing|cancelled`, `processing → shipped|cancelled`, and `shipped → delivered`. `delivered` and `cancelled` are terminal. Repeating the current status is idempotent. `updatedAt` indicates the most recent status/order update; no separate status audit trail or notes are stored.
- **Recipient fields:** only the confirmed name, phone, state, and postal/PIN code are stored. No street address/city is added. Phone validation accepts 7–15 digits, allows common punctuation, and normalizes to digits; this is deliberately not tied to a country. State and postal code are bounded, non-empty strings without a country-specific format.
- **Catalog baseline:** sample/demo products have a name, category, optional description, decimal price, and active flag. No inventory enforcement or destructive product/category delete endpoint is included. Admin product/category edits affect current catalog reads; order line snapshots are immutable.
- **Authentication choice:** opaque server-side sessions in PostgreSQL, seven-day fixed expiry, HTTP-only `SameSite=Strict` cookie, origin checking for mutations, exact-origin credentialed CORS when `APP_ORIGIN` is configured, and 20 authentication attempts per IP per 15 minutes. A deployment with cross-site frontend/API origins needs a same-site reverse proxy or a separately approved cookie/CSRF contract.

The order policy, catalog currency/attributes, and destination detail beyond the four required fields remain product decisions. These assumptions are confined to this backend implementation and do not claim changes to the shared product requirements.

## Checks

Focused validation/status tests: `npm test`. Type-check: `npm run typecheck`. Build: `npm run build`. Database integration requires a configured PostgreSQL instance; apply migrations and seed using the steps above. At minimum, verify with an admin and customer session that role checks, ownership, checkout rollback, and status visibility work in the target deployment.
