# Lumora E-Commerce — AI Agent Engineering & Security Guidelines

## 1. Project Identity & Tech Stack
- **Project:** Lumora (Clothing-Only E-Commerce Platform)
- **Framework:** Next.js 15+ (App Router) with strict TypeScript
- **Styling:** Tailwind CSS v4
- **Database & ORM:** PostgreSQL with Prisma ORM
- **Validation:** Zod (for all API payloads, forms, and environment variables)
- **Architecture:** Full-stack Next.js (Frontend + Route Handlers `/api/...` + Server Actions). Do NOT create a separate Express/MongoDB backend.

## 2. Non-Negotiable Security & Privacy Rules
1. **Backend-Enforced Role-Based Access Control (RBAC):**
   - NEVER rely on frontend UI hiding for security.
   - Enforce authentication and role checks (`ADMIN` vs `CUSTOMER`, plus `isActive === true`) strictly on the backend across Next.js `middleware.ts`, Server Components, Server Actions, and every `/api/*` Route Handler.
2. **Zero IP & Device Tracking (Privacy-First):**
   - NEVER collect, log, store, or inspect user/admin IP addresses (`x-forwarded-for`, `req.ip`) or `User-Agent` strings anywhere in the database, audit logs, or server logs.
3. **PCI-DSS Zero-Touch Payments:**
   - NEVER collect, accept, log, or store credit/debit card numbers, expiry dates, or CVVs on the frontend or backend.
   - Online payments MUST use PayHere Hosted Checkout redirect + server-side `md5sig` webhook verification (`/api/payments/payhere/notify`).
4. **Tamper-Proof Authentication & Admin Hardening:**
   - NEVER store auth tokens, roles, or session flags in `localStorage` or `sessionStorage`.
   - Hash all passwords using **Argon2id** and issue sessions exclusively via `HttpOnly`, `Secure`, `SameSite=Strict` JWT cookies.
   - Enforce **TOTP Two-Factor Authentication (2FA)** and **account-level brute-force lockout** (`failedLoginAttempts >= 5` locks account for 15 minutes via `lockedUntil`) on Admin login.
   - Record all admin login attempts (success/failure) and admin mutations in `AdminAuditLog` with before/after snapshots (strictly without IP/User-Agent data).
5. **Atomic Server-Side Order Integrity:**
   - Never trust client-sent prices, totals, or stock counts. Calculate `totalLkr` on the server from PostgreSQL records and decrement `ProductVariant.stock` inside a `prisma.$transaction()`.

## 3. Zero-Hardcode Policy
- Never hardcode secrets, API keys, merchant IDs, database URLs, admin credentials, or URLs in source code.
- Validate all environment variables at startup via `src/lib/env.ts` using Zod.
- Seed initial admin accounts only from `.env` variables inside `prisma/seed.ts`.

## 4. Code Style, Comments & Reusable UI Standards
1. **Mandatory One-Line Comments:**
   - Every file, helper function, API handler, middleware check, Prisma query block, and UI component logic block MUST include concise, clear one-line comments (`// ...`) explaining its purpose.
2. **Strict Reusable Component Architecture:**
   - Build atomic, typed, reusable UI components under `src/components/ui/` (`Button.tsx`, `Card.tsx`, `Input.tsx`, `Select.tsx`, `Badge.tsx`, `Modal.tsx`, `Table.tsx`, `EmptyState.tsx`) and domain components under `src/components/shop/` and `src/components/admin/`.
   - Never duplicate raw Tailwind button/card markup across pages; compose pages using reusable components with clean variant props.

## 5. Business & Domain Rules
- **Catalog Scope:** Clothes only (`TSHIRTS`, `SHIRTS`, `DRESSES`, `PANTS`, `HOODIES`, `OUTERWEAR`) across genders (`MEN`, `WOMEN`, `UNISEX`).
- **Inventory Variants:** Track stock per clothing size (`XS`, `S`, `M`, `L`, `XL`, `XXL`) via `ProductVariant`.
- **Currency:** Whole LKR integers only (`priceLkr`, `totalLkr` — e.g., `4500` = `Rs. 4,500`). Never use cents/100x multipliers or `$`.
- **Shipping:** No shipping fees (`totalLkr` equals item subtotal).
- **Payment Methods:** Support `COD` (Cash on Delivery) and `PAYHERE` only.

## 6. Module-Wise Execution Discipline
Follow the approved roadmap strictly one module at a time:
- **Docs:** Architecture & Security, DB Schema, API Specs, Module Roadmap
- **Phase 0:** Next.js + TypeScript + Tailwind v4 + Prisma setup, Reusable UI library (`Button`, `Card`, etc.), and clean UI migration
- **Module 1:** Auth, Admin 2FA, Account Lockout, Backend RBAC & User Management
- **Module 2:** Clothing Catalog, Size Variants & Admin Product CRUD
- **Module 3:** Cart & Server-Side Stock Validation
- **Module 4:** Checkout (`COD` + `PayHere`), Order History & Tracking
- **Module 5:** Admin Dashboard Aggregations & Privacy-Safe Audit Logs

## 7. UI Theme Tokens
- Use the Theme 1 semantic Tailwind classes `bg-primary`, `text-primary-foreground`, `bg-background`, `bg-surface`, `bg-accent`, `text-muted`, `border-border`, `bg-success-bg`, `text-success`, `bg-warning-bg`, `text-warning`, `bg-danger-bg`, and `text-danger`.
- Never duplicate raw hex color values or invent one-off color tokens inside components.
- Use the `font-sans` and `font-serif` font variables for interface text and editorial headings.

## 8. Mandatory Automated Testing
- Every module must include automated Vitest unit and/or integration tests under `tests/`.
- Every UI module must include component and form interaction tests in `*.ui.test.tsx` files using React Testing Library, alongside backend/API tests.
- `npm test` must pass with zero failures before completing any module.
