# EasyShop Architecture and Implementation Contract

## 1. Purpose and status

This document translates the confirmed scope in `docs/requirements.md` into a shared backend/frontend contract. It is not approval for the items explicitly labeled **proposal** or **open decision**.

The repository currently contains requirements and agent instructions only; there is no application source, package manifest, framework, test runner, or established application layout to preserve. The implementation must use Node.js and TypeScript with PostgreSQL for APIs/persistence, and React with TypeScript for the UI. Choose additional libraries and deployment details only when needed and record them as implementation choices.

## 2. System components and responsibilities

- **React/TypeScript web application**
  - Presents separate customer and admin dashboard experiences.
  - Customer experience: registration/sign-in, catalog discovery, cart, wishlist, checkout, order history/status.
  - Admin experience: product/category management and order viewing/status updates.
  - Uses the API as the authority for identity, roles, prices, and persisted state. UI route guards improve navigation but do not grant access.
  - Handles loading, empty, validation, success, and API error states.
- **Node.js/TypeScript API**
  - Owns authentication, validation, role checks, catalog queries, cart/wishlist persistence, checkout, and order history/status.
  - Exposes JSON over HTTP. All authorization checks occur server-side on every protected operation.
  - Never accepts a client-supplied role as authority; public registration creates customer accounts only.
- **PostgreSQL**
  - Persists users, catalog, customer cart/wishlist, orders, and order-item/address snapshots.
  - Uses foreign keys, uniqueness constraints, and transactions for checkout and other multi-row changes.
- **Seed/bootstrap**
  - Initializes a sample catalog as demo data. Seeding must be repeatable and must not overwrite subsequent admin edits.
  - No admin credentials or public admin-registration flow are specified; see open decisions.

No payment interface, payment API, payment-provider integration, or payment processing is part of this design.

### Minimum layout guidance

No existing application folders exist. Keep the chosen layout minimal and conventional: separate backend and frontend source areas (or equivalent packages in a workspace), with backend database/migration/seed code and frontend API client/pages/components. This is a proposal, not a prescribed monorepo or framework structure.

## 3. Data model and persistence contract

Names below describe logical entities; physical naming and migration conventions can follow the implementation's selected tooling. IDs should be opaque stable identifiers. Store timestamps consistently (UTC recommended).

| Entity | Minimum data and behavior |
|---|---|
| `User` | `id`, `name`, normalized unique `email`, normalized unique `phone`, `passwordHash`, `role` (`customer` or `admin`), creation/update timestamps. Passwords are never stored or returned in plaintext. |
| `Category` | `id`, `name`, stable `slug` or equivalent unique key, timestamps. Categories are listable publicly; create/edit is admin-only. |
| `Product` | `id`, `categoryId`, `name`, optional description, `price` as a fixed-precision decimal, active/listable flag, timestamps. Sample products are seeded. Admins can add/edit. |
| `Cart` / `CartItem` | One persisted cart per customer; item references product and has positive quantity. Cart reads should reflect current catalog data. |
| `WishlistItem` | Customer/product association with a uniqueness constraint so adding the same product twice is idempotent. |
| `Order` | `id`, customer, creation/update timestamps, status, checkout-recipient snapshot, and order total derived from persisted line snapshots. |
| `OrderItem` | Order/product reference plus immutable product-name and unit-price snapshots and quantity, so later catalog edits do not rewrite order history. |

**Address fields confirmed by the brief:** recipient name, phone number, state, and PIN/postal code. Persist these on the order as a checkout snapshot. Do not silently add street/address-line fields. Whether this is sufficient for a delivery demonstration is an open decision.

**Product/catalog details not settled:** currency, required product attributes beyond a name/category/price, image handling, inventory/stock, and product/category deletion semantics. The minimum model above is a proposed demo baseline. Do not implement stock reservation or inventory enforcement unless approved. Prefer restricting product/category management to add/edit; destructive delete/archive behavior requires a decision.

Use database constraints for unique normalized email/phone and category keys; valid foreign keys; positive product prices and cart/order quantities; and non-null required values. Validate at the API boundary as well. Checkout must use a database transaction to validate cart contents, snapshot current product names/prices and the confirmed recipient fields, create the order/lines, and clear the cart only when order creation commits. A failed checkout must leave the cart intact.

## 4. API conventions

The route prefix `/api/v1` is a **proposal** because no existing API convention exists. All routes below use that prefix for consistency in this contract. JSON is UTF-8. Successful single-resource responses use `{ "data": <resource> }`; collections use `{ "data": [ ... ], "meta": { ... } }` (empty `meta` may be omitted where pagination is not implemented). IDs are opaque strings.

Errors use:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "fields": { "phone": "Invalid phone number." },
    "requestId": "..."
  }
}
```

`fields` and `requestId` may be omitted when not applicable. Do not return stack traces, password hashes, or sensitive implementation details.

### Authentication and account

| Method and route | Access | Request | Success and expected failures |
|---|---|---|---|
| `POST /api/v1/auth/register` | Public | `{ "name", "email", "phone", "password" }` | `201 { data: { id, name, email, phone, role } }`; `400`/`422` invalid fields; `409` duplicate email or phone. Creates only a customer. |
| `POST /api/v1/auth/login` | Public | `{ "identifier", "password" }`, where identifier is email or phone | `200 { data: { user: { id, name, email, phone, role } } }`; generic `401` for invalid credentials. |
| `POST /api/v1/auth/logout` | Authenticated | Empty JSON or no body | `204`; clears/revokes the current session. |
| `GET /api/v1/auth/me` | Authenticated | — | `200 { data: { id, name, email, phone, role } }`; `401` if unauthenticated. |

Session transport is not fixed by the brief. **Proposal:** use a secure, HTTP-only, same-site session cookie for a browser app, with CSRF protection appropriate to the chosen deployment. If a different mechanism is selected, document its storage, expiry, logout/revocation, and CSRF/XSS implications before frontend integration. Public registration must never accept `role`.

### Public catalog and customer cart/wishlist

| Method and route | Access | Request | Success and expected failures |
|---|---|---|---|
| `GET /api/v1/categories` | Public | Optional — | `200 { data: [{ id, name, slug }] }`. |
| `GET /api/v1/products` | Public | Optional query: `q`, `categoryId`, `sort=price_asc|price_desc` | `200 { data: [{ id, categoryId, name, description?, price, currency? }] }`. Search is case-insensitive over the product name (description matching is optional until product fields are agreed); category and sort filters may be combined. Default order is stable and deterministic. Invalid category/sort query returns `400`. |
| `GET /api/v1/products/{productId}` | Public | — | `200 { data: product }`; `404` if absent or not publicly listable. |
| `GET /api/v1/cart` | Customer | — | `200 { data: { items: [{ productId, name, price, quantity, lineTotal }], total } }`; empty cart is an empty `items` array. |
| `PUT /api/v1/cart/items/{productId}` | Customer | `{ "quantity": positiveInteger }` | `200 { data: cart }`; sets quantity (idempotent); `400`/`422` invalid quantity; `404` unavailable product. |
| `DELETE /api/v1/cart/items/{productId}` | Customer | — | `204`; removing an absent line is idempotent. |
| `GET /api/v1/wishlist` | Customer | — | `200 { data: [{ productId, name, price, ... }] }`; empty list is valid. |
| `PUT /api/v1/wishlist/items/{productId}` | Customer | Empty JSON or no body | `204`; adding an existing item is idempotent; `404` unavailable product. |
| `DELETE /api/v1/wishlist/items/{productId}` | Customer | — | `204`; removing an absent item is idempotent. |

Cart and wishlist endpoints are customer-owned: derive the owner from the authenticated identity, never from a request-supplied customer ID. Guest cart/wishlist support is not confirmed; this contract requires sign-in for these operations unless product stakeholders decide otherwise. Unavailable/inactive products cannot be newly added or checked out. Existing cart lines for products made inactive should be returned in a way that lets the UI explain they cannot be checked out.

### Checkout and customer orders

| Method and route | Access | Request | Success and expected failures |
|---|---|---|---|
| `POST /api/v1/orders` | Customer | `{ "recipient": { "name", "phone", "state", "postalCode" } }`; items are taken from the server-side cart | `201 { data: { id, status, createdAt, recipient, items, total } }`. Does not request, collect, or process payment. `400`/`422` invalid/missing fields or empty cart; `409` if cart contains an unavailable product or cannot be ordered. |
| `GET /api/v1/orders` | Customer | Optional pagination query may be added consistently | `200 { data: [order summaries], meta? }`, only the current customer's orders. |
| `GET /api/v1/orders/{orderId}` | Customer | — | `200 { data: order }`; `404` both for absent and another customer's order, avoiding ownership disclosure. |

Checkout requires non-empty recipient name/state/postal code and a valid phone value. Exact length, locale, and postal-code format rules need product confirmation; validate conservatively without assuming a single country format. Order item prices and names are server-derived snapshots, never trusted from the client. There is no payment step. Order creation does not reserve stock under the current scope.

### Admin catalog and order operations

Every `/api/v1/admin/**` route requires an authenticated `admin` role. A customer receives `403`; unauthenticated requests receive `401`.

| Method and route | Request | Success and expected failures |
|---|---|---|
| `GET /api/v1/admin/products` | Optional filters consistent with public catalog | `200 { data: [products] }`, including products not publicly listable if such a flag is used. |
| `POST /api/v1/admin/products` | `{ "name", "categoryId", "price", "description?", ...agreedFields }` | `201 { data: product }`; `400`/`422` invalid data; `404` unknown category. |
| `PATCH /api/v1/admin/products/{productId}` | Partial editable product fields | `200 { data: product }`; `400`/`422` invalid data; `404` product/category not found. |
| `GET /api/v1/admin/categories` | — | `200 { data: [categories] }`. |
| `POST /api/v1/admin/categories` | `{ "name" }` | `201 { data: category }`; `400`/`422` invalid data; `409` duplicate name/key. |
| `PATCH /api/v1/admin/categories/{categoryId}` | `{ "name" }` or agreed editable fields | `200 { data: category }`; `400`/`422` invalid data; `404` missing category; `409` duplicate name/key. |
| `GET /api/v1/admin/orders` | Optional status filter and pagination | `200 { data: [order summaries], meta? }`. |
| `GET /api/v1/admin/orders/{orderId}` | — | `200 { data: order }`; `404` if absent. |
| `PATCH /api/v1/admin/orders/{orderId}/status` | `{ "status": "..." }` | `200 { data: order }`; `400`/`422` invalid or disallowed transition after status policy is agreed; `404` missing order. Status changes update the persisted order and are visible through customer order reads. |

The confirmed admin scope is managing products/categories and viewing/updating orders. Product/category delete/archive, admin analytics, dashboard summary metrics, and order notes are not included absent a decision.

## 5. Validation, authorization, and failure behavior

- **Password:** minimum 8 characters, at least one uppercase letter, one lowercase letter, and one number. Enforce at registration on the server and give field-level validation feedback. Never log passwords. Password hashing algorithm/parameters are an implementation choice; use a maintained password-hashing library and store only its hash.
- **Registration/login:** normalize email and phone consistently before uniqueness/lookup. Registration rejects duplicate email or phone (`409`). Login accepts either identifier and returns the same generic invalid-credentials response for unknown identifier and wrong password.
- **Input validation:** reject malformed JSON, unsupported sort/status values, non-positive quantities/prices, invalid IDs, and missing required checkout fields. Bound user-controlled strings and query sizes. Exact field limits and locale-specific phone/postal validation remain product decisions.
- **Authorization:** authenticate each protected request; check role on the server for every admin route. Customers can only read/write their own cart, wishlist, and orders. Do not trust client role, order ownership, item price, or checkout line items.
- **Concurrency/integrity:** use transactions for order creation and atomic cart/wishlist/order mutations as needed. Protect unique constraints against races and translate expected conflicts into stable API errors.
- **Status codes:** `200` read/update, `201` creation, `204` successful empty response, `400` malformed request/query, `401` unauthenticated/invalid credentials, `403` wrong role, `404` missing or not-owned resource, `409` uniqueness/state conflict, `422` syntactically valid but invalid fields/state, and `500` unexpected server failure. A consistent implementation may use `400` or `422` for validation, but should choose one convention and use it consistently.
- **Failures:** unexpected failures return a generic `500` error envelope and are logged server-side with a request/correlation ID, without secrets. Database failure must not partially create an order or clear a cart.
- **Abuse protections:** request rate limiting for authentication and safe security headers are recommended implementation protections, not new product features.

## 6. User and data flows

1. **Register/sign in:** customer submits required identity fields and password; API validates, persists a customer account, and establishes an authenticated session. Login accepts email or phone plus password.
2. **Discover catalog:** browser fetches categories and products; search, category, and price sort are query parameters to the API. Catalog content is seeded initially and later maintained by admins.
3. **Manage cart/wishlist:** authenticated customer makes idempotent add/set/remove calls; API derives customer ownership from the session and returns persisted state.
4. **Checkout:** customer enters the four confirmed recipient fields; UI submits only those recipient fields. API reads cart and live product data, validates availability, snapshots line details and recipient, creates order in a transaction, and clears cart upon commit. No payment data or payment service is involved.
5. **Track order:** customer dashboard fetches only the current customer's order history/detail. Admin status changes are visible on the next read/refresh; live push notifications are not specified.
6. **Admin operations:** separate admin UI calls admin endpoints. API enforces admin role regardless of UI visibility. Product/category edits affect subsequent catalog reads but do not rewrite historical order-line snapshots.

## 7. Implementation ownership and integration sequence

### `03-backend-developer`

- Establish the smallest backend structure consistent with the eventual tooling; implement PostgreSQL schema/migrations and repeatable sample catalog seeding.
- Implement API DTOs/routes, validation, authentication/session behavior, ownership/role authorization, error envelope, and transaction rules in this contract.
- Resolve an open decision with system design/product rather than hard-coding unresolved status transitions, address requirements, currency, inventory, or destructive catalog operations.
- Publish any implementation-specific auth/session and field-format decisions before frontend integration; update this document when approved.

### `04-frontend-developer`

- Establish the smallest React/TypeScript UI structure; provide distinct customer and admin dashboard experiences.
- Implement customer and admin flows against the routes and DTOs above; keep authorization enforcement on the backend, and provide appropriate loading/empty/error states.
- Do not add a payment interface, guest cart behavior, unconfirmed address fields, or status semantics as if approved.
- Coordinate any required response-shape change with the backend/system-design owner before changing the shared contract.

### Shared sequence and assumptions

1. Confirm or explicitly defer the open decisions below, especially admin bootstrap, auth transport, order statuses/transitions, currency, and whether more address fields are needed.
2. Backend establishes schema, seed behavior, auth, shared error/DTO shapes, and catalog endpoints. Frontend can scaffold screens against this contract but should not invent unresolved semantics.
3. Backend completes cart/wishlist and transactional checkout/order endpoints; frontend integrates customer purchase/order flows.
4. Backend completes admin catalog/order routes and role checks; frontend integrates admin dashboard.
5. Both sides verify the same contract with focused tests, including role separation, validation, checkout without payment, and customer visibility of admin status updates. Report only checks actually run.

## 8. Assumptions and open decisions

These are not approved requirements; product owner/business analyst confirmation is required where they affect behavior:

1. **Order status policy (open):** exact status values, initial status, permitted transitions, who may perform each transition, and whether transitions need notes/audit history. Suggested demo vocabulary only: `pending`, `processing`, `shipped`, `delivered`, `cancelled`. Do not treat this list or any transition as approved. Store status flexibly until policy is confirmed; record change timestamps, and add a status-history entity only if audit/history is requested.
2. **Delivery address (open):** only recipient name, phone, state, and PIN/postal code are confirmed. Confirm whether street/address lines, city, or other destination detail is needed. Do not add fields before confirmation.
3. **Catalog ownership (confirmed at high level; details open):** admins add/edit products and categories; initial products are seeded demo data. Confirm required product attributes, image handling, currency, delete/archive rules, and whether category changes with existing products need restrictions.
4. **Admin provisioning (open):** no admin signup or bootstrap credential process is specified. Decide a secure initial admin provisioning method before operating the admin dashboard; do not expose public admin registration.
5. **Authentication implementation (proposal):** browser session cookie is recommended, but token/session mechanism, expiry, deployment origins, and CSRF handling are not approved by the brief.
6. **Cart/account behavior (assumption):** cart and wishlist require authentication and are per-customer; guest persistence/merge is not in scope unless approved.
7. **Pricing and inventory (open):** currency, rounding/display rules, discounts/tax/shipping calculations, stock, and reservation are unspecified. Proposed minimum is one configured catalog currency with no tax/shipping/payment calculations and no inventory enforcement, pending confirmation. Do not derive a final currency or financial policy without product input.
8. **Dashboard/reporting (open):** dashboard summary cards, analytics, notifications, and live status updates are unspecified; basic lists and refresh/read behavior are sufficient for this contract.
9. **Frameworks, libraries, layout, deployment, and API prefix (proposal):** no implementation repository/tooling exists yet; select minimal suitable tooling and document decisions without treating them as product requirements.
