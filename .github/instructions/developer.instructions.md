---
description: Shared implementation conventions for application code
applyTo: "**/*.{ts,tsx,js,jsx}"
---

## Project-wide guidance

EasyShop is a demo e-commerce application with separate customer and admin dashboards. Follow the confirmed scope in `docs/requirements.md` and the API/data-flow contract in `docs/architecture.md`. Do not add payment interfaces or integrations. Before editing, inspect the repository and follow its existing structure, naming, formatting, dependencies, and scripts. Ask for clarification when requirements and the contract materially conflict. Make focused changes, preserve unrelated behavior, keep types safe, and update directly related tests and documentation.

## Backend instructions

For backend work, use Node.js and TypeScript with PostgreSQL. Implement APIs and persistence according to the architecture contract. Enforce customer/admin authorization on the server, validate registration and login inputs including the specified password rules, and handle cart, wishlist, checkout address, orders, history, and tracking consistently with the approved requirements.

## Frontend instructions

For frontend work, use React with TypeScript. Implement the customer and admin experiences according to the approved user flows and API contract. Keep customer and admin views distinct, handle expected loading, empty, success, and error states, and do not rely on UI-only restrictions for authorization.

## Verification

Run the smallest relevant existing checks and report exact results. Never imply that an unrun check passed.