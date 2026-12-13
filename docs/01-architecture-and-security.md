# Lumora E-Commerce — System Architecture & Security Specification

## 1. Tech Stack
- **Framework:** Next.js 15+ (App Router) with strict TypeScript (`strict: true`)
- **Styling:** Tailwind CSS v4
- **Database:** PostgreSQL
- **ORM:** Prisma ORM (`prisma/schema.prisma`)
- **Validation:** Zod (API request bodies, query params, forms, and environment variables)
- **Password Hashing:** Argon2id (`@node-rs/argon2`)
- **Session Tokens:** `jose` (Edge-compatible JWT signed with `JWT_SECRET`, stored in `HttpOnly`, `Secure`, `SameSite=Strict` cookies)
- **Admin 2FA:** TOTP (`otplib` + `qrcode` for authenticator app enrollment)
- **Payments:** Cash on Delivery (`COD`) + PayHere Hosted Checkout (PCI-DSS Zero-Touch)

## 2. Target Directory Structure
```text
Lumora-ecommerce-website/
├── AGENTS.md
├── docs/
│   ├── 01-architecture-and-security.md
│   ├── 02-database-schema.md
│   ├── 03-api-endpoints.md
│   └── 04-module-roadmap.md
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── src/
│   ├── middleware.ts                 # Edge RBAC route protection (/admin/*, /account/*)
│   ├── app/
│   │   ├── (shop)/                   # Public storefront pages (Home, Shop, Product, Cart, Checkout, Tracking)
│   │   ├── (auth)/                   # Login, Register, Admin Login + 2FA verification
│   │   ├── (account)/                # Authenticated customer profile & order history
│   │   ├── admin/                    # Admin protected pages (Dashboard, Products, Orders, Customers, Audit Logs)
│   │   └── api/                      # REST Route Handlers (/auth, /products, /orders, /payments, /admin)
│   ├── components/
│   │   ├── ui/                       # Atomic reusable UI primitives (Button, Card, Input, Select, Badge, Modal, Table, EmptyState)
│   │   ├── shop/                     # Storefront components (ProductCard, SizeSelector, CartDrawer, OrderTimeline)
│   │   ├── admin/                    # Admin components (AdminSidebar, ProductFormModal, AuditLogTable, StatCard)
│   │   └── layout/                   # Header, Footer, AdminShell
│   ├── lib/
│   │   ├── env.ts                    # Zod environment variable validator (zero hardcode)
│   │   ├── prisma.ts                 # Singleton Prisma client
│   │   ├── auth.ts                   # Argon2id hashing, JWT sign/verify, cookie helpers
│   │   ├── totp.ts                   # TOTP 2FA secret generation & verification
│   │   ├── payhere.ts                # Server-side MD5 hash & webhook signature verifier
│   │   └── currency.ts               # LKR formatting helper (Rs. 4,500)
│   └── server/
│       ├── guards.ts                 # Backend RBAC guards (requireAuth, requireAdmin)
│       ├── audit.ts                  # Privacy-safe AdminAuditLog writer
│       └── validations/              # Shared Zod schemas (auth, product, order)
├── .env.example
└── package.json
```

## 3. Security Architecture

### 3.1 Backend-Enforced RBAC
- Authentication and active-account checks must be enforced in `middleware.ts`, Server Components, Server Actions, Route Handlers, and all protected service functions.
- Supported roles are `CUSTOMER` and `ADMIN`.
- A protected principal must satisfy both `authenticated === true` and `isActive === true`.
- Admin endpoints must additionally require `role === "ADMIN"`.
- Frontend route hiding, navigation changes, and UI button removal are not authorization controls.
- Middleware must redirect unauthenticated customers from `/(account)/*` and all `/admin/*` routes.
- Route Handlers must return `401` for missing/invalid sessions and `403` for valid sessions without the required role or active status.

### 3.2 Session and Cookie Security
- Sessions are signed JWTs created with `jose` and `JWT_SECRET`.
- JWTs must be issued only in `HttpOnly`, `Secure`, `SameSite=Strict` cookies.
- Authentication tokens, roles, user IDs, and session flags must never be stored in `localStorage`, `sessionStorage`, or writable client cookies.
- Server-side cookie verification must be used on every protected backend request.
- JWT payloads must contain an account identifier and expiration claims only where necessary; role and active status must be revalidated from PostgreSQL or a securely bounded server cache.
- Logout must revoke or invalidate the browser session according to the implemented session model.

### 3.3 Password and Admin Login Security
- Passwords must be hashed with Argon2id through `@node-rs/argon2`.
- Password verification must use constant-time-safe library behavior and must not reveal whether email or password was invalid.
- Admin login must require TOTP verification after password authentication.
- Admin accounts use `failedLoginAttempts` and `lockedUntil`.
- When `failedLoginAttempts >= 5`, set `lockedUntil` to 15 minutes from the failed attempt and reject subsequent login attempts until the lock expires.
- A successful login must reset `failedLoginAttempts` and `lockedUntil`.
- Password-reset and account lockout flows must avoid account enumeration.

### 3.4 Privacy and Audit Logging
- The system must not collect, inspect, log, store, or expose IP addresses or user-agent strings.
- Do not read `x-forwarded-for`, `req.ip`, `User-Agent`, or equivalent device/network metadata.
- `AdminAuditLog` must record admin actor, action, resource type, resource ID, and before/after snapshots.
- Audit snapshots must contain only the application data necessary to explain the mutation and must exclude secrets, password hashes, TOTP secrets, JWT values, IP addresses, and device metadata.
- All admin login success and failure attempts must create audit log records with no IP or device fields.
- Audit log reads must be available only to authenticated active admins.

### 3.5 Payment Security
- The frontend must never accept or transmit card number, expiry date, or CVV fields.
- Checkout must offer only `COD` and `PAYHERE`.
- `COD` orders must be created server-side after variant and stock validation.
- PayHere requests must be created server-side with environment-provided merchant values.
- `/api/payments/payhere/notify` must verify `md5sig` server-side before changing payment or order state.
- Notification handlers must be idempotent and must never trust client-provided payment status, amount, or signature fields.
- PayHere secrets and merchant identifiers must exist only in validated environment variables.

### 3.6 Atomic Order Integrity
- Checkout Route Handlers and Server Actions must read product variants from PostgreSQL.
- Client payloads may contain only variant IDs and requested quantities, plus delivery and payment selections.
- Prices, totals, shipping, and stock availability must be calculated only by the server.
- Shipping is always zero because `totalLkr` equals item subtotal.
- Order creation and stock decrements must run inside `prisma.$transaction()`.
- Variant stock checks and decrements must prevent overselling under concurrent checkout requests.
- On failure, the transaction must not create an order or mutate stock.

## 4. Validation and Environment
- Every API payload, Route Handler query parameter, form submission, and environment variable must use Zod.
- `src/lib/env.ts` must validate environment variables at startup and export a typed configuration object.
- Required environment values must include database connectivity, JWT signing configuration, Argon2 configuration if applicable, PayHere merchant configuration, application URL, and initial admin seed values.
- No secret or environment value may be hardcoded in source code.
- Initial admin accounts may be seeded only from environment variables in `prisma/seed.ts`.
- `.env.example` must list variable names without real values or credentials.

## 5. Reusable UI Architecture
- Build typed primitives under `src/components/ui/`: `Button`, `Card`, `Input`, `Select`, `Badge`, `Modal`, `Table`, and `EmptyState`.
- Build domain components under `src/components/shop/` and `src/components/admin/`.
- Reuse `AdminSidebar`, `AdminShell`, `ProductFormModal`, `AuditLogTable`, `StatCard`, `ProductCard`, `SizeSelector`, `CartDrawer`, and `OrderTimeline`.
- Pages must compose reusable components and must not duplicate raw Tailwind button or card markup.
- Server Components must fetch server-owned data and pass serializable props to Client Components.
- Mutating UI actions must call Server Actions or protected Route Handlers.

## 6. Data and API Boundaries
- PostgreSQL is the only application database.
- Prisma is the only application ORM.
- Route Handlers must live below `src/app/api/`.
- REST endpoints must return JSON and use `400`, `401`, `403`, `404`, `409`, `422`, and `500` status codes as appropriate.
- All monetary values are whole LKR integers.
- No cents or `$` representations may appear in application data or API contracts.
- Every file, helper function, API handler, middleware check, Prisma query block, and UI component logic block must include concise `// ...` comments explaining purpose.
