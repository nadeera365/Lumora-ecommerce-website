# Lumora Codebase Audit

**Audit scope:** repository root, frontend source, documentation, backend folder, and dependency manifests.
**Date:** 2026-12-05
**Finding:** this is currently a frontend prototype backed by sample JSON and browser storage. The planned backend is not implemented.

## 1. Tech Stack and Folder Structure

### Implemented stack

- **Frontend framework:** React 19.1.1 with Vite 7.1.14 and React Router DOM 7.9.6.
- **Styling:** Tailwind CSS 4.3.5 via `@tailwindcss/vite`.
- **State management:** React Context plus `localStorage`; no Redux or server-state library.
- **API client:** `axios` is imported in `frontend/src/api/products.js` and legacy `frontend/src/pages/Orders.jsx`, although it is not declared in `frontend/package.json` or `frontend/package-lock.json`. The production build succeeds only because of the existing installation state, not a reproducible direct manifest dependency.
- **Database:** none implemented. MongoDB/Mongoose is planned only in documentation.
- **Backend:** none implemented; `backend/` is empty.
- **Lint/build:** ESLint 9 with Vite plugin, React Hooks, and React Refresh.

### Directory layout

```text
Lumora-ecommerce-website/
|-- backend/                 Empty; planned Node/Express/MongoDB API
|-- docs/
|   |-- 01-requirements.md
|   |-- 02-ER-diagram.md
|   `-- 03-api-endpoints.md
|-- frontend/
|   |-- public/              Static images and Vite asset
|   `-- src/
|       |-- App.jsx          React Router route declarations
|       |-- api/products.js  Axios attempt with JSON fallback
|       |-- components/      Layout, shop, cart, admin, and UI components
|       |-- context/         StoreContext and StoreProvider
|       |-- data/            products.json and mockAdmin.js
|       |-- pages/           Storefront and admin screens
|       `-- utils/           Money and local-order storage helpers
|-- README.md
`-- frontend/package.json
```

The backend status is explicitly recorded as not started in [README.md](README.md:7). The requirements also describe it as planned in [01-requirements.md](docs/01-requirements.md:3).

## 2. Database Schema Summary

There is no executable schema, migration, Mongoose model, SQL migration, or database connection. The following is design-only and comes from [02-ER-diagram.md](docs/02-ER-diagram.md:3):

### `users` collection

| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | MongoDB primary key |
| `name` | string | Customer display name |
| `email` | string | Intended login identifier |
| `passwordHash` | string | Plain password must never be stored |
| `role` | string | `customer` or `admin` |
| `createdAt` | date | Account creation timestamp |

Relationship: one user may place many orders via `orders.user`.

### `products` collection

| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | MongoDB primary key |
| `slug` | string | Intended public URL identifier |
| `name` | string | Product name |
| `image` | string | Relative image path |
| `priceCents` | number | Integer minor units |
| `category` | string | Clothing, Footwear, or Accessories |
| `gender` | string | Men, Women, or Unisex |
| `stock` | number | Available quantity |
| `description` | string | Product copy |
| `ratingStars` | number | ER field; differs from implemented nested `rating.stars` |
| `ratingCount` | number | ER field; differs from implemented nested `rating.count` |

The implemented catalog shape in [products.json](frontend/src/data/products.json:1) uses `id`, `slug`, `rating: { stars, count }`, and no MongoDB `_id`.

### `orders` collection

| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | MongoDB primary key |
| `orderNo` | string | Example `LM-1234567` |
| `user` | ObjectId | Optional; guest checkout allowed |
| `customerName` | string | Checkout name |
| `email` | string | Checkout email |
| `phone` | string | Checkout phone |
| `address` | string | Shipping address |
| `city` | string | Shipping city |
| `subtotalCents` | number | Pre-shipping amount |
| `shippingCents` | number | Delivery charge |
| `totalCents` | number | Grand total |
| `status` | string | Pending, Processing, Shipped, Delivered, or Cancelled |
| `paymentMethod` | string | Intended payment provider |
| `paymentStatus` | string | Unpaid or Paid |
| `createdAt` | date | Order creation timestamp |

Order items are embedded, with design fields `product` (ObjectId), `name`, `priceCents`, and `quantity`.

### Browser-only persistence

- Cart: `lumora_cart` in [StoreProvider.jsx](frontend/src/context/StoreProvider.jsx:14). Legacy key `cart` is used by [cart.jsx](frontend/src/cart.jsx:10).
- Customer session: `lumora_user` in [StoreProvider.jsx](frontend/src/context/StoreProvider.jsx:39).
- Admin session flag: `lumora_admin` in [StoreProvider.jsx](frontend/src/context/StoreProvider.jsx:47).
- Last order: `lumora_last_order` in [orders.js](frontend/src/utils/orders.js:1).
- Legacy orders: `orders` in [cart.jsx](frontend/src/cart.jsx:11).

## 3. API Endpoints Inventory

No endpoint has an implementation. The inventory below is the planned contract in [03-api-endpoints.md](docs/03-api-endpoints.md:3).

| Method | Endpoint | Access | Intended payload | Current status/issues |
|---|---|---|---|---|
| POST | `/api/auth/register` | Public | `name`, `email`, `password`, `confirm` | UI exists but creates a local user object with no password storage or API call. |
| POST | `/api/auth/login` | Public | `email`, `password` | UI only; accepts any non-empty browser form and derives name from email. |
| POST | `/api/auth/forgot-password` | Public | `email` | Displays an alert only; no API call. |
| GET | `/api/auth/me` | Customer | Bearer token | Not implemented. |
| POST | `/api/admin/login` | Public | `email`, `password` | Sets `lumora_admin=true` for any submission and accepts no credential check. |
| GET | `/api/products` | Public | Optional `gender`, `category`, `search`, `sort` | Axios client added, but Axios is undeclared; fallback silently uses local JSON. |
| GET | `/api/products/:idOrSlug` | Public | Path ID or slug | Axios client uses fallback local lookup only. |
| POST | `/api/products` | Admin | Product fields | No UI/API implementation; Add button has no handler. |
| PUT | `/api/products/:id` | Admin | Product fields | No UI/API implementation; Edit button has no handler. |
| DELETE | `/api/products/:id` | Admin | Product ID | Not implemented. |
| POST | `/api/orders` | Public or customer | Customer details, cart items, totals, payment method | Checkout writes only to localStorage. |
| GET | `/api/orders/my` | Customer | Bearer token | Not implemented; UI reads only the last local order. |
| GET | `/api/orders/track/:orderNo` | Public | Order number | Tracking input is non-functional and timeline is static. |
| GET | `/api/admin/orders` | Admin | Optional pagination/status filters | Admin uses static `recentOrders`. |
| PUT | `/api/admin/orders/:id/status` | Admin | `status` | No status update control/handler. |
| GET | `/api/admin/stats` | Admin | None | Admin uses static `stats` and catalog count. |
| GET | `/api/admin/customers` | Admin | Optional pagination/search | Admin uses static `customers`. |
| POST | `/api/payments/payhere/notify` | PayHere server | Provider callback fields/signature | Placeholder only. |

## 4. Bugs, Security Flaws, and Code Smells

### Critical

- **No real authentication or authorization:** customer login only stores a client-side object in [StoreProvider.jsx](frontend/src/context/StoreProvider.jsx:38); admin login only stores a boolean in [StoreProvider.jsx](frontend/src/context/StoreProvider.jsx:46). [AdminLoginPage.jsx](frontend/src/pages/admin/AdminLoginPage.jsx:14) navigates to the dashboard regardless of email/password. [AdminLayout.jsx](frontend/src/components/layout/AdminLayout.jsx:16) trusts the localStorage boolean. This is not access control and can be bypassed by editing browser storage or directly invoking UI routes.
- **Passwords are never handled securely:** [LoginPage.jsx](frontend/src/pages/LoginPage.jsx:8) captures password but does not use it. [RegisterPage.jsx](frontend/src/pages/RegisterPage.jsx:10) validates confirmation only and stores neither password nor hash.
- **There is no server-side order integrity:** [CheckoutPage.jsx](frontend/src/pages/CheckoutPage.jsx:16) generates order ID/total in the browser and persists only in [orders.js](frontend/src/utils/orders.js:3). A malicious or stale client can invent totals, item prices, and order status.
- **PayHere payment is not implemented:** [CheckoutPage.jsx](frontend/src/pages/CheckoutPage.jsx:43) claims PayHere but only says it will be connected; no callback verification or payment status transition exists.

### High

- **Missing backend input validation:** no backend route or validation schema exists; all frontend fields rely on HTML `required` attributes only. No email format, phone format, string length, quantity bounds, stock check, enum validation, or server-side ID validation exists.
- **Client-side admin/customer data exposure:** fake customer emails, order data, revenue, and catalog are shipped in public bundles through [mockAdmin.js](frontend/src/data/mockAdmin.js:1) and [products.json](frontend/src/data/products.json:1). These are demo data but must not become a trust boundary for real records.
- **LocalStorage state is tamperable:** cart quantities/prices, user identity, and admin status can all be modified directly. The client does not validate/rehydrate cart structure or IDs, and `read()` in [StoreProvider.jsx](frontend/src/context/StoreProvider.jsx:3) tolerates malformed JSON but leaves malformed valid JSON possible.
- **No XSS/HTML issue found at present, but unsafe user rendering is not isolated:** the app uses React text escaping. There is no HTML rendering or `dangerouslySetInnerHTML`.
- **No hardcoded production secrets found.** The only fixed admin email is demo-only in [AdminLoginPage.jsx](frontend/src/pages/admin/AdminLoginPage.jsx:11).
- **Forgot-password flow is a placeholder:** [ForgotPasswordPage.jsx](frontend/src/pages/ForgotPasswordPage.jsx:6) uses an alert and does not issue a reset token or email.

### Medium and code smells

- **Quantity and stock bugs:** `MAX_QTY` and stock are not consistently enforced. `StoreProvider.updateQty` can accept negative/NaN values and uses `Math.min` only for upper bounds; [StoreProvider.jsx](frontend/src/context/StoreProvider.jsx:27). Product page can add a quantity when it exceeds remaining stock.
- **Duplicate cart implementations:** [StoreProvider.jsx](frontend/src/context/StoreProvider.jsx:14) uses `lumora_cart` and `{qty}`, while legacy [cart.jsx](frontend/src/cart.jsx:4) uses `cart` and `{quantity}`. Legacy components import `useCart` and are not mounted by [App.jsx](frontend/src/App.jsx:29), but they create two incompatible state/data models.
- **Legacy/active page duplication:** [frontend/src/pages/Product.jsx](frontend/src/pages/Product.jsx) and [frontend/src/pages/Orders.jsx](frontend/src/pages/Orders.jsx) duplicate [ProductPage.jsx](frontend/src/pages/ProductPage.jsx) and [OrdersPage.jsx](frontend/src/pages/OrdersPage.jsx). They are not in the route table and rely on a separate cart implementation.
- **Silent API fallback:** [products.js](frontend/src/api/products.js:6) catches every error and returns sample data, making network, 401, 500, and schema failures indistinguishable.
- **Undeclared API dependency:** `axios` is used but absent from [package.json](frontend/package.json:9). `dayjs` and `axios` are also imported by the legacy [Orders.jsx](frontend/src/pages/Orders.jsx:1), but neither is declared.
- **Unwired product/admin actions:** Add/Edit in [AdminProductsPage.jsx](frontend/src/pages/admin/AdminProductsPage.jsx:8), status updates, checkout payment, and wishlist in [ProductCard.jsx](frontend/src/components/shop/ProductCard.jsx:27) are not connected to state or APIs.
- **Tracking is static:** [TrackingPage.jsx](frontend/src/pages/TrackingPage.jsx:7) ignores the entered order number and always shows the four stages.
- **Search behavior mismatch:** [ShopPage.jsx](frontend/src/pages/ShopPage.jsx:19) performs search and filters locally; the designed API contract expects server-side query parameters.
- **Data shape mismatch:** design uses `ratingStars/ratingCount`, while JSON uses `rating.stars/rating.count`; design uses MongoDB `ObjectId`/`slug`, while frontend currently keys products by `id`.
- **Monetary mismatch:** [StoreProvider.jsx](frontend/src/context/StoreProvider.jsx:58) uses `Rs. 790` shipping from `Rs. 100,000` free threshold. [README.md](README.md:78) documents `Rs. 450` from `Rs. 10,000`. Product descriptions instead mention `$50` in [products.json](frontend/src/data/products.json:15), creating another currency rule inconsistency.
- **Order totals/admin units mismatch:** [mockAdmin.js](frontend/src/data/mockAdmin.js:3) stores admin totals in rupee-style whole values, while [AdminOrdersPage.jsx](frontend/src/pages/admin/AdminOrdersPage.jsx:14) multiplies by 100 and [AdminDashboardPage.jsx](frontend/src/pages/admin/AdminDashboardPage.jsx:20) does the same. This does not match the cents convention of the ER model.
- **Broken error handling/validation:** checkout, login, register, and forgot-password flows have no loading/error states or server response handling.
- **No N+1 query issue yet:** no ORM or database query code exists. It will become relevant once orders and embedded items are implemented; calculate stats and customer order counts in indexed aggregation queries rather than per-record queries.
- **Linter configuration weakness:** `npm run lint` returns 135 JSX/import-related false warnings but no errors. It is not clean enough to serve as a release gate. There are real unused imports and duplicated exports to clean.

## 5. Frontend-Backend Mismatches

### Routes and data source mismatches

| Area | Frontend behavior | Backend/design expectation | Impact |
|---|---|---|---|
| Products | Reads static `products.json` in active Shop/Product/Home pages. | `/api/products` and `/api/products/:idOrSlug`. | Any API data would not require or use this implementation. |
| Catalog ratings | Uses `rating.stars/count`. | ER design uses `ratingStars/ratingCount`. | Response mapping and sort logic can break. |
| Product lookup | Finds only `id` in `ProductPage`. | Endpoint accepts `idOrSlug`; JSON contains both. | `/product/:id` can work only for ID, not slug. |
| Product API fallback | Uses `/api/products` and `/api/products/:id`. | Express routes do not exist. | Falls back silently to JSON after timeout/error. |
| Cart | Stored under `lumora_cart` with `qty`. | Cart is intentionally browser-only, so no mismatch on persistence. | Legacy `cart`/`quantity` model is incompatible. |
| Checkout | Saves one order locally with browser-generated ID/status. | `POST /api/orders` should derive server totals and status. | UI and database contract are not connected. |
| My orders | Reads `lumora_last_order` only. | `GET /api/orders/my` should return full user order history. | Only one order is visible and guest/user ownership is absent. |
| Tracking | Static stage list; input not submitted. | `GET /api/orders/track/:orderNo`. | No real lookup or status update. |
| Authentication | `localStorage` stores user/admin flags. | JWT Bearer header and `/auth/me`. | No session verification or token lifecycle. |
| Admin | Mock arrays and local boolean. | Role-protected admin routes and stats APIs. | UI can only render demo values. |
| Payments | Placeholder text. | Signed PayHere notification endpoint. | Cannot complete or verify checkout. |

### State management findings

- **Active provider:** [StoreProvider.jsx](frontend/src/context/StoreProvider.jsx:13) combines cart, user, admin, and search state in one Context.
- **No persistence synchronization across tabs:** no `storage` event listener updates state between tabs.
- **No error/loading state:** API module has fallback but no UI loading or failure state.
- **No auth guard for account routes:** [AccountPage.jsx](frontend/src/pages/AccountPage.jsx:11) redirects based on browser-stored `user`; no server session verification.
- **No route guard based on user role:** [AdminLayout.jsx](frontend/src/components/layout/AdminLayout.jsx:16) checks only `lumora_admin === 'true'`.
- **No stale cart validation:** cart state can contain deleted products or malformed prices after catalog updates.
- **No checkout stock validation:** cart can exceed stock and submit quantities above `MAX_QTY`.

## 6. Validation and Verification

- `npm run build` in `frontend/`: succeeds; Vite built 92 modules.
- `npm run lint` in `frontend/`: completes with 0 errors and 135 warnings, mainly JSX false-positive unused-import warnings from the current ESLint setup plus genuine unused imports.
- Backend test/build commands: none; `backend/` has no package manifest or source.

## 7. Prioritized Remediation

1. Implement and secure the Express/MongoDB backend before exposing real authentication or checkout.
2. Replace boolean/localStorage authentication with server-issued JWT, password hashing, refresh/logout policy, and server role checks.
3. Move cart/checkout totals and stock validation to the server; verify signed PayHere callbacks before setting payment status.
4. Replace mock admin data with protected APIs and role authorization.
5. Define one canonical product, cart, order, user, and error response schema shared with the frontend.
6. Remove or isolate legacy [cart.jsx](frontend/src/cart.jsx), [Orders.jsx](frontend/src/pages/Orders.jsx), and [Product.jsx](frontend/src/pages/Product.jsx).
7. Add axios to `package.json` or standardize on `fetch`; add loading/error states and stop silent API fallback in production.
8. Align cents, shipping threshold, currency, and quantity/stock rules across code and documentation.
9. Add input validation, email normalization, rate limiting, password policy, and safe error responses to all future routes.
