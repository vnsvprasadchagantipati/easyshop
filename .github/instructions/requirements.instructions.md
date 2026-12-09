---
description: EasyShop project overview, preferred stack, and requirements discovery guidance
applyTo: "docs/requirements.md"
---

## Project overview

EasyShop is a demo e-commerce application being built for presentation to a panel through an AI SDLC pipeline. It has separate customer and admin roles, with role-appropriate dashboards.

## Confirmed product scope

- Customers can register with name, email, and phone number, then sign in using email or phone number and a password.
- Passwords must be at least 8 characters and contain at least one uppercase letter, one lowercase letter, and one number.
- Customers can search products, filter by category, sort prices low-to-high or high-to-low, manage a cart and wishlist, check out, track orders, and view order history.
- Checkout collects recipient name, phone number, state, and PIN/postal code. There is no payment interface or payment-provider integration; do not add one unless the user changes scope.
- The application has a separate admin dashboard. Specific admin actions are not yet defined and must be clarified or explicitly proposed by system design, not treated as approved requirements.

## Preferred stack

- Backend APIs and database work: Node.js and TypeScript with PostgreSQL.
- Frontend: React with TypeScript.
- Follow the repository's existing structure and tooling. System design must document any additional framework, library, or deployment choices as a proposal unless approved by the user.

## Requirements and handoff

Requirements must reflect confirmed user intent. Separate confirmed requirements, assumptions, open questions, and out-of-scope items. Capture user workflows and verifiable acceptance criteria. Clarify material unknowns, including admin capabilities, product/catalog ownership, and order status/tracking behavior; do not silently invent policy or business rules. Keep the approved brief concise and implementation-ready, and save it to `docs/requirements.md` for handoff to system design.