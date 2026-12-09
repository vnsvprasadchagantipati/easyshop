# EasyShop QA Report

**Run date:** 2026-12-09  
**Acceptance references:** `docs/requirements.md`, `docs/architecture.md`  
**Scope:** Follow-up frontend and backend fixes from QA and code review, plus focused retesting. Changes were limited to `frontend/`, `backend/`, and this report.

## Summary

The P2 admin offline-preview defect, customer logout-state isolation, literal product search, and category reseeding issues were fixed. All 30 frontend and 10 backend tests pass; frontend typecheck, lint, and build and backend typecheck/build pass. All four measured frontend coverage metrics meet the 70% target. Actual backend admin mutations remain unverified because no admin test credentials/bootstrap configuration were available.

## Commands and results

Node `v26.14.0` and npm `11.21.3` were selected by prepending the supplied Node directory to `PATH` in PowerShell; `npm.cmd` was used because PowerShell script execution is restricted.

| Package | Command (run from package directory) | Result |
|---|---|---|
| Frontend | `npm.cmd test -- --reporter=dot` | Pass; 30 tests across 10 files. |
| Frontend | `npm.cmd run test:coverage -- --coverage.reportOnFailure` | Pass; 30 tests across 10 files and coverage generated. |
| Frontend | `npm.cmd run typecheck` | Pass |
| Frontend | `npm.cmd run lint` | Pass |
| Frontend | `npm.cmd run build` | Pass |
| Frontend | `npm.cmd audit --audit-level=moderate` | Pass; 0 vulnerabilities |
| Backend | `npm.cmd test` | Pass; 10 tests, 0 failures |
| Backend | `npm.cmd run typecheck` | Pass |
| Backend | `npm.cmd run build` | Pass |
| Backend | `npm.cmd audit --omit=dev` | Pass; 0 vulnerabilities |

### Frontend coverage

Coverage was measured with the existing Vitest V8 instrumentation after the admin-preview and session-isolation fixes.

| Metric | Result | Target | Status |
|---|---:|---:|---|
| Statements | 85.54% (426/498) | 70% | Met |
| Branches | 70.69% (234/331) | 70% | Met |
| Functions | 84.00% (147/175) | 70% | Met |
| Lines | 92.47% (344/372) | 70% | Met |

The backend has no coverage script or instrumentation configured; backend coverage is **unmeasured**, not a pass.

## Verification evidence

- **API/runtime:** `GET http://localhost:4000/health` returned 200. Seeded categories/products were available; the isolated PostgreSQL listener on port 55439 was reachable.
- **Playwright browser workflows:** Using the integrated browser against the Vite app configured with `VITE_API_BASE_URL=http://localhost:4000`:
  - Product search returned the matching notebook; category filtering plus ascending and descending price sorts produced correctly ordered product lists.
  - Customer registration led to an authenticated session. Cart and wishlist contents remained visible after navigation/reload.
  - Checkout required name, phone, state, and PIN/postal code; submitting blank fields was blocked. A valid checkout created an order and tracking detail without payment UI/data.
  - Order history showed the created pending order and its tracking page showed the pending status and recipient snapshot.
  - No payment UI was present in the checkout workflow. A source scan found no payment-provider/payment-processing integration in frontend or backend production source.
  - Admin demo preview supported product/category create/edit and order-status update, but those changes were local demo state, not backend mutations.
- **Isolated HTTP checks:** A transient Node `fetch` harness (no new dependency or test file) made 46 passing assertions before a later second-customer login hit the API’s authentication rate limit. A rerun through a separate local loopback address verified registration 201, login 200, another customer’s order read 404, and customer access to admin orders 403. Checks covered password boundaries (including valid minimum length), duplicate email/phone, email and formatted-phone login, role-injection rejection, seeded catalog search/filter/sorts, empty results, bad query/quantity/address inputs, cart/wishlist persistence and idempotency, checkout rollback/success/cart clearing, order history/detail, logout, malformed JSON, and customer/admin authorization.
- **Literal search smoke:** The live public catalog returned 6 products without a search term, and 0 products for literal `%` and `_` queries; these characters no longer act as SQL wildcards.
- **Frontend failure handling:** Focused unit tests exercise duplicate/invalid auth, checkout 422, API 503 product/cart/wishlist errors, admin API-load errors, persisted customer state, and isolation of cart/wishlist/orders across logout, failed sign-in, and a subsequent customer sign-in.

## Defect and handoff

**P2 — Admin offline-preview fallback loses seeded catalog data — fixed**

- **Affected flow:** Admin data-load failure → “Launch offline admin preview.”
- **Reproduction:** Render `AdminPage` for an authenticated admin; return HTTP 503 for admin products/categories/orders; click “Launch offline admin preview.”
- **Expected:** Offline demo shows sample products, categories, and orders, stays manageable, and clears the stale API error.
- **Original actual:** The demo banner appeared, but local product/category lists remained empty and the API error stayed visible.
- **Reproduction:** `npm.cmd test -- src/test/admin-flows.test.tsx -t 'shows an admin load error'` failed at the seeded product assertion before the fix.
- **Fix:** When `demoMode` activates, `AdminPage` now synchronizes its local product/category lists from the demo store data, clears stale error/notice state, and ends any loading state. `StoreProvider.enterDemo` already supplies the sample products, categories, and orders.
- **Regression coverage:** `frontend/src/test/admin-flows.test.tsx` now checks the product list, category selector/list, order list, and disappearance of the prior alert after the user launches the offline preview.
- **Retest:** The focused reproduction passes (1 passed, 2 skipped); full frontend suite passes (30/30). Typecheck, lint, build, and all coverage targets pass.
- **Handoff:** The prior handoff reference `9e71fdf3-5dba-4d60-9fa1-2938cf81e147` is superseded by this completed fix. No repository issue was available/created.

**Medium — Customer data remains in client state across logout — fixed**

- **Affected flow:** Customer A signs out, then another customer attempts or completes sign-in in the same app session.
- **Expected:** Logout immediately clears the customer-specific cart, wishlist, and orders; a failed or subsequent sign-in must not display the previous customer's data. Public catalog state remains intact.
- **Fix:** `StoreProvider` now clears cart, wishlist IDs/product rows, and orders on logout and before a new login attempt. Public catalog data is not reset.
- **Regression coverage:** `frontend/src/test/store-errors.test.tsx` loads customer A's cart, wishlist, and order; verifies logout clears all three; verifies a failed customer B sign-in leaves them clear; and verifies customer B sees only their own order after refreshing order history.
- **Retest:** The focused store test passes (5 tests); full frontend suite passes (30/30). Typecheck, lint, build, and coverage pass; updated overall coverage is 85.54% statements, 70.69% branches, 84.00% functions, and 92.47% lines.

**Low — Product search interprets LIKE wildcards — fixed**

- **Affected routes:** Public `GET /products` and admin `GET /admin/products`.
- **Fix:** Search terms now escape backslash, `%`, and `_` and use an explicit PostgreSQL escape character for case-insensitive literal-substring matching.
- **Regression coverage:** Backend unit tests verify escaping for each wildcard and mixed input. A live public API smoke check confirmed `%` and `_` return no matches rather than the full catalog.
- **Retest:** Backend tests pass (10/10); typecheck, build, and production dependency audit pass.

**Low — Reseeding after a category rename can create a duplicate — fixed**

- **Affected flow:** Run `db:seed` after an admin renames a seeded category.
- **Fix:** Seeding resolves existing sample categories through their stable sample-product slugs, including categories renamed before this fix. Category edits now preserve category slugs for future seed runs.
- **Regression coverage:** An in-memory database test simulates the earlier rename behavior, reruns the seed, checks category/product counts and associations, then verifies a new rename also remains idempotent.
- **Retest limitation:** The seed scenario was not run against PostgreSQL because no backend `DATABASE_URL` was available to the backend task. PostgreSQL-specific seed execution after rename remains unverified.

## Blockers and remaining risks

- **Real admin API integration:** No admin session credentials or bootstrap environment were supplied (`backend/.env` is absent). Therefore real backend product/category create/edit and order-status mutations could not be exercised. Frontend API tests use mocks, and browser admin operations above used local demo mode only. Customer attempts against protected admin routes returned 403.
- **Database outage behavior:** The isolated database was kept running; no database fault was injected. API/database-error rollback behavior under an actual DB outage remains unverified. Frontend service-error states were tested with HTTP/network mocks.
- **Test data:** QA-created customer accounts and an order remain in the isolated test database; no supported delete/reset operation was available during this run. They are not production data.
- **Retest complete:** All frontend and backend unit checks, frontend coverage targets, typechecks/builds, dependency audits, and the live literal-search smoke passed. Real admin API mutations and PostgreSQL reseeding after a category rename remain unverified.
