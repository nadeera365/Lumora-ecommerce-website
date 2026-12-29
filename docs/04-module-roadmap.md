# Lumora E-Commerce — Module Roadmap

## 1. Execution Rules
- Execute each module only after the preceding required module passes its verification checks.
- Do not start the next module while an earlier module has unresolved critical security or data-integrity defects.
- Do not create a separate Express or MongoDB backend.
- Implement only the current module, directly related supporting types, and required tests.
- Preserve existing behavior as modules replace the React/Vite prototype with Next.js App Router.
- Follow [AGENTS.md](../AGENTS.md) and the architecture, database, and API specifications for every module.

## 2. Documentation

**Deliverables**
- `docs/01-architecture-and-security.md`
- `docs/02-database-schema.md`
- `docs/03-api-endpoints.md`
- `docs/04-module-roadmap.md`

**Exit criteria**
- Architecture and security boundaries are documented.
- PostgreSQL/Prisma models and relationships are complete.
- Every planned Route Handler has method, payload, access, and error behavior.
- The roadmap is one-module-at-a-time with verifiable exit criteria.

## 3. Phase 0 — Next.js, Prisma, and Reusable UI

**Scope**
- Replace or migrate the Vite frontend into Next.js 15+ App Router.
- Enable strict TypeScript.
- Configure Tailwind CSS v4.
- Configure Prisma for PostgreSQL.
- Add Zod environment validation in `src/lib/env.ts`.
- Add the Prisma singleton in `src/lib/prisma.ts`.
- Implement reusable UI primitives: `Button`, `Card`, `Input`, `Select`, `Badge`, `Modal`, `Table`, and `EmptyState`.
- Implement layout and domain components in `src/components/layout`, `src/components/shop`, and `src/components/admin`.
- Add `.env.example`.
- Add initial catalog and product data migration strategy without secrets.

**Requirements**
- No MongoDB package or Express backend.
- No hardcoded database URL, API key, merchant ID, credential, or URL.
- No raw duplicated Tailwind buttons/cards across migrated pages.
- Add concise purpose comments to every file, helper, UI logic block, middleware check, and Prisma query block.

**Exit criteria**
- `npm run build` succeeds.
- `npm run lint` succeeds without blocking errors.
- Prisma schema loads and database migrations apply.
- Environment variables fail safely when missing or invalid.
- Home, Shop, Product, Cart, and layout shells use reusable typed components.

## 4. Module 1 — Authentication, 2FA, Lockout, and RBAC

**Scope**
- Implement Argon2id registration and login.
- Implement JWT cookie signing/verification with `jose`.
- Implement active-account and role guards.
- Implement TOTP secret enrollment and verification for admins.
- Implement `failedLoginAttempts >= 5` lockout for 15 minutes.
- Implement customer and admin login/logout Route Handlers.
- Implement `middleware.ts`, Server Component guards, and Route Handler guards.
- Implement `AdminAuditLog` login attempts and mutations.

**Deliverables**
- `src/lib/auth.ts`
- `src/lib/totp.ts`
- `src/server/guards.ts`
- `src/server/audit.ts`
- `/api/auth/*` and `/api/admin/login`
- Admin 2FA enrollment and verification UI

**Security requirements**
- Never store auth data in browser storage.
- Never expose password hashes or TOTP secrets.
- Admin audit snapshots must exclude secrets and privacy metadata.
- Admin route protection must exist on the backend even if UI routes are hidden.
- Failed and successful admin logins must create audit records.
- Lockout must reset after a successful login or lock expiration.

**Exit criteria**
- Passwords are Argon2id hashes.
- Customer login works with HttpOnly/Secure/SameSite=Strict cookies.
- Admin login requires TOTP after password verification.
- Fifth failed login activates a 15-minute lock.
- Direct access to protected routes returns `401` or `403`.
- No IP or user-agent fields are collected or logged.

## 5. Module 2 — Clothing Catalog and Size Variants

**Scope**
- Implement clothing-only categories and gender enums.
- Implement `Product` and `ProductVariant` Prisma models.
- Implement public product list/detail endpoints.
- Implement size variant CRUD for active admins.
- Migrate catalog UI to server-backed data.
- Implement `XS`, `S`, `M`, `L`, `XL`, and `XXL`.

**Deliverables**
- Product list/detail Server Components or Route Handlers.
- Admin product list and product form modal.
- Variant stock and whole-LKR price controls.
- Zod product and variant validation schemas.

**Security and domain requirements**
- Reject footwear, accessories, other categories, unsupported genders, and unsupported sizes.
- Return whole `priceLkr` values and never cents or dollars.
- Prevent duplicate `[productId, size]` variants.
- Prevent non-admin product mutations.
- Audit product and variant mutations with before/after snapshots.

**Exit criteria**
- Public catalog uses PostgreSQL/Prisma data.
- Product search/filter/sort parameters are validated and server-side.
- Admin can create, edit, deactivate, and restore supported product variants.
- Variant stock cannot be negative.
- Catalog CRUD is RBAC-protected and audited.

## 6. Module 3 — Cart and Server-Side Stock Validation

**Scope**
- Implement cart variant selection and quantity state.
- Implement server-side cart resolution.
- Validate variant existence, active status, stock, and quantity.
- Prepare checkout payloads containing only variant IDs and quantities.
- Remove client-trusted product prices and totals.

**Deliverables**
- Cart Route Handlers or authenticated cart Server Actions.
- `SizeSelector`, `CartDrawer`, cart summary, and quantity controls.
- Shared Zod cart item schema.

**Requirements**
- Quantity must be a positive integer.
- A quantity must not exceed current variant stock.
- Guest and authenticated cart behavior must reconcile safely.
- Cart must display server-resolved price and stock.
- Cart must never be a source of authoritative price.

**Exit criteria**
- Cart item and quantity mutations are validated server-side.
- Deleted, inactive, or out-of-stock variants cannot be checked out.
- No cart endpoint accepts client price or total fields.
- Concurrent stock reservations or transaction checks have a defined failure behavior.

## 7. Module 4 — Checkout, Orders, and PayHere

**Scope**
- Implement `COD` and `PAYHERE` checkout.
- Implement server-side order totals and stock transactions.
- Implement order history and public tracking.
- Implement PayHere Hosted Checkout and MD5 notification verification.
- Implement atomic order creation and stock decrement.

**Deliverables**
- `src/lib/payhere.ts`
- `/api/orders`
- `/api/orders/my`
- `/api/orders/track/:orderNo`
- `/api/payments/payhere/notify`
- Checkout and order timeline UI

**Requirements**
- `totalLkr` equals the server-calculated item subtotal.
- Shipping fee is always zero.
- No payment card fields may exist.
- PayHere callback signature must be verified.
- Callback processing must be idempotent.
- COD payment status starts unpaid or pending according to the finalized order state.

**Exit criteria**
- A successful checkout creates order and items transactionally.
- Stock decrements in the same transaction.
- Concurrent overselling is prevented.
- Failed transactions leave stock and order data unchanged.
- PayHere callback cannot be replayed into duplicate updates.
- Order history is restricted to its owner or an active admin.

## 8. Module 5 — Admin Dashboard and Privacy-Safe Audit Logs

**Scope**
- Implement server-side admin dashboard aggregations.
- Implement admin order list and status mutation.
- Implement customer list.
- Implement privacy-safe audit log UI and API.
- Implement status transitions and audit before/after snapshots.

**Deliverables**
- `/api/admin/stats`
- `/api/admin/orders`
- `/api/admin/orders/:id/status`
- `/api/admin/customers`
- `/api/admin/audit-logs`
- Dashboard, order, customer, and audit UI

**Requirements**
- All dashboard and admin endpoints require active admin role.
- Revenue and totals use whole-LKR aggregate values.
- No dashboard request performs N+1 record loop calculations.
- Audit snapshots exclude credentials, secrets, cookies, TOTP secrets, IP addresses, and user-agent values.
- Login attempts and mutations are audited.

**Exit criteria**
- Dashboard data comes from aggregate database queries.
- Admin order status can change only through validated transitions.
- Customer and audit data are paginated and protected.
- Audit logs contain actor, action, resource, and sanitized snapshots.
- Repository passes build, lint, tests, and security review.
