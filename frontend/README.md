# EasyShop frontend

React + TypeScript frontend for the EasyShop customer and admin experiences.

## Requirements

- Node.js 20.19+ or 22.12+ and npm

## Setup

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:5173`. Set `VITE_API_BASE_URL` to the backend origin (default `http://localhost:4000`). The app calls `/api/v1` and sends browser credentials with `credentials: "include"` for the backend's HTTP-only, `SameSite=Strict` session cookie. For local cross-origin development, configure backend `APP_ORIGIN` to the Vite origin (`http://localhost:5173`); deploy frontend and API same-site or behind a same-site reverse proxy.

Products and money fields from the API arrive as decimal strings and are normalized to numbers in `src/api.ts`. Amounts are presented in unspecified catalog units because the backend does not provide a currency. A catalog-only demo fallback is used only for network-unreachable development requests and is visibly labeled. To preview customer/admin actions offline, use the explicit demo buttons on the sign-in page; demo mutations are local only.

## Scripts

- `npm run dev` — Vite development server
- `npm run typecheck` — TypeScript typecheck
- `npm run lint` — ESLint
- `npm test` — focused Vitest tests
- `npm run test:coverage` — coverage run
- `npm run build` — typecheck and production build

## Integration assumptions

- Registration creates a customer but does not establish a session; successful registration is followed by email/password sign-in, then persisted cart and wishlist hydration.
- On startup, `/auth/me` restores the session and customer cart/wishlist. The wishlist endpoint returns product rows; the store keeps their `productId` values.
- Customer `/orders` and admin `/admin/orders` return summary DTOs. Customer tracking fetches `/orders/:orderId` for recipient and item details. Admin list rows use `recipientName`, and money fields are normalized from decimal strings.
- Product-create requests send only the schema-supported name, category, price, and description fields (no `active` field).
- Checkout sends only `recipient.name`, `recipient.phone`, `recipient.state`, and `recipient.postalCode`; no street address or payment fields are added.
- Demo order statuses are `pending`, `processing`, `shipped`, `delivered`, and `cancelled` as labels only. The architecture leaves transitions open, so the API remains authoritative and disallows assumptions at the contract level.
- Currency is intentionally not inferred. No tax, shipping, payment, or inventory behavior is implemented.
