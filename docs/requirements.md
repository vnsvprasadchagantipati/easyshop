# EasyShop Requirements Brief

## Project overview

EasyShop is a demo e-commerce application for presentation to a panel. Work is expected to follow the AI SDLC pipeline: requirements, system design, implementation, QA, and code review.

## Users and roles

- **Customer:** Uses shopping features and a customer dashboard.
- **Admin:** Uses a separate admin dashboard to manage the product catalog and orders.
- Customer and admin access must be role-separated.

## Functional requirements

### Customer

- Register with name, email address, phone number, and password.
- Sign in using either email address or phone number and a password.
- Require passwords to be at least 8 characters and contain at least one uppercase letter, one lowercase letter, and one number.
- Search products, filter by category, and sort prices from low to high or high to low.
- Add and remove products from a shopping cart and wishlist.
- Check out by providing recipient name, phone number, state, and PIN/postal code.
- View order history and see order-status updates made by an admin.

### Admin

- Use a dashboard separate from the customer dashboard.
- Add and edit products and categories. The catalog should include preloaded sample products and remain manageable by admins.
- View orders and update their statuses. Customers can see the resulting updates.

## Technical constraints

- Backend APIs and database: Node.js and TypeScript with PostgreSQL.
- Frontend: React with TypeScript.
- Follow the repository's existing structure and tooling.
- No payment interface or payment-provider integration is in scope.

## Acceptance criteria

- A customer can register and sign in using either supported identifier, with invalid passwords rejected according to the stated rules.
- Customers can search and filter the catalog, sort by price in both directions, and manage cart and wishlist contents.
- Checkout captures the required recipient name, phone number, state, and PIN/postal code and creates an order without requesting or processing payment.
- Customers can review their order history and see status changes made by an admin.
- Admins can manage catalog products/categories and view and update orders; customer access cannot perform admin actions.
- The application has distinct customer and admin dashboard experiences.

## Out of scope

- Payment collection, payment UI, and payment-provider integrations.
- Any functionality not confirmed above should not be treated as an approved requirement.

## Assumptions and open decisions for system design

- Preloaded products are sample/demo data; admins can manage the catalog after initialization.
- Admins update order status and customers see those updates. Exact status values, allowed transitions, and whether status changes include notes or timestamps remain to be proposed in system design.
- The confirmed checkout fields do not include a street address. System design should flag whether additional address fields are needed for a realistic delivery demonstration rather than silently adding them.
- Product attributes, inventory behavior, and the details of dashboard summaries are not yet specified; propose only what is needed for the demo and clearly label proposals.
