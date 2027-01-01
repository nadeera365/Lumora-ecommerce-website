# Lumora E-Commerce — API Endpoint Specification

## 1. API Conventions
- Base path: `/api`
- Response format: JSON
- Authentication: `HttpOnly`, `Secure`, `SameSite=Strict` JWT cookie
- Authorization: active `CUSTOMER` or active `ADMIN` role enforced by server guards
- Validation: Zod schemas for all JSON bodies, query parameters, and path parameters
- Currency: whole-LKR `Int` values in `priceLkr` and `totalLkr`
- Shipping: no shipping fee

## 2. Authentication Endpoints

### `POST /api/auth/register`
- **Access:** Public
- **Payload:** `{ "name": "string", "email": "string", "password": "string", "confirmPassword": "string" }`
- **Validation:** normalized email, name length, password policy, matching confirmation
- **Response:** `201` customer account created; no password or password hash returned
- **Errors:** `400` invalid input, `409` email already registered

### `POST /api/auth/login`
- **Access:** Public
- **Payload:** `{ "email": "string", "password": "string" }`
- **Behavior:** verify Argon2id hash and active status; issue JWT cookie only after successful authentication
- **Response:** `200` with safe public user identity
- **Errors:** `400`, `401`, `403`

### `POST /api/auth/forgot-password`
- **Access:** Public
- **Payload:** `{ "email": "string" }`
- **Behavior:** create a one-time server-side reset record and send reset instructions
- **Response:** `200` generic success response that does not confirm account existence
- **Errors:** `400`

### `GET /api/auth/me`
- **Access:** Active authenticated customer or admin
- **Payload:** none
- **Response:** `{ "id", "name", "email", "role", "isActive" }`
- **Errors:** `401`, `403`

### `POST /api/auth/logout`
- **Access:** Authenticated
- **Payload:** none
- **Behavior:** invalidate/clear the server-backed session and expire the JWT cookie
- **Response:** `204`
- **Errors:** `401`

### `POST /api/admin/login`
- **Access:** Public
- **Payload:** `{ "email": "string", "password": "string", "totpCode": "string" }`
- **Behavior:** enforce account lockout and TOTP verification for admin accounts
- **Response:** `200` and HttpOnly session cookie after password and TOTP verification
- **Errors:** `400`, `401`, `403`, `423`
- **Audit:** every success/failure is recorded in `AdminAuditLog` without IP or user-agent data

## 3. Product Endpoints

### `GET /api/products`
- **Access:** Public
- **Query:** `gender`, `category`, `search`, `sort`, `page`, `pageSize`
- **Response:** `{ "items": [Product], "page": number, "pageSize": number, "total": number }`
- **Product shape:** `{ "id", "slug", "name", "description", "category", "gender", "image", "variants" }`
- **Current issue:** not implemented in the existing frontend prototype

### `GET /api/products/:idOrSlug`
- **Access:** Public
- **Path:** `idOrSlug`
- **Response:** product with active variants and stock availability
- **Errors:** `404`

### `POST /api/products`
- **Access:** Active admin
- **Payload:**
  ```json
  {
    "slug": "string",
    "name": "string",
    "description": "string",
    "category": "TSHIRTS",
    "gender": "MEN",
    "image": "string",
    "variants": [
      { "size": "M", "priceLkr": 4500, "stock": 10 }
    ]
  }
  ```
- **Validation:** clothing category/gender/size enums, unique slug, positive whole-LKR price, non-negative stock
- **Response:** `201` created product
- **Errors:** `400`, `401`, `403`, `409`, `422`

### `PUT /api/products/:id`
- **Access:** Active admin
- **Payload:** full or partial product fields plus variants
- **Behavior:** update product and variant inventory atomically
- **Response:** `200` updated product
- **Errors:** `400`, `401`, `403`, `404`, `409`, `422`

### `DELETE /api/products/:id`
- **Access:** Active admin
- **Behavior:** soft-delete or deactivate product and active variants
- **Response:** `204`
- **Errors:** `401`, `403`, `404`, `409`

## 4. Cart Endpoints

### `GET /api/cart`
- **Access:** Active customer or guest
- **Response:** authenticated cart items or guest cart data resolved by variant IDs
- **Behavior:** return variant name, size, current server price, stock, and quantity

### `PUT /api/cart/items`
- **Access:** Active customer or guest
- **Payload:** `{ "variantId": "string", "quantity": 1 }`
- **Validation:** quantity integer greater than zero, variant exists and is active
- **Response:** `200` resolved cart summary
- **Errors:** `400`, `404`, `409`

### `DELETE /api/cart/items/:variantId`
- **Access:** Active customer or guest
- **Response:** `204`
- **Errors:** `404`

## 5. Order Endpoints

### `POST /api/orders`
- **Access:** Active authenticated user (`HttpOnly` session cookie required; guest checkout is not permitted)
- **Payload:**
  ```json
  {
    "items": [
      { "variantId": "string", "quantity": 1 }
    ],
    "customer": {
      "name": "string",
      "email": "string",
      "phone": "string",
      "address": "string",
      "city": "string"
    },
    "paymentMethod": "COD"
  }
  ```
- **Server behavior:** verify active session cookie before validating payloads or touching stock; derive `userId` strictly from the verified session; derive prices and `totalLkr` from variants; verify stock; create order and decrement stock transactionally
- **Response:** `201` `{ "id", "orderNo", "totalLkr", "status", "paymentMethod", "paymentStatus" }`
- **Errors:** `400`, `401` authentication required, `409` insufficient stock, `422`

The client must not send `priceLkr`, `totalLkr`, stock, `userId`, or shipping fee fields. The `/checkout` route also requires an active authenticated session (redirecting unauthenticated visits to `/login?next=/checkout`), while guests may still browse and manage local `/cart` before signing in.

### `GET /api/orders/my`
- **Access:** Active customer
- **Query:** `page`, `pageSize`
- **Response:** paginated orders belonging only to the authenticated user
- **Errors:** `401`, `403`

### `GET /api/orders/:id`
- **Access:** Owner or active admin
- **Response:** order details and item snapshots
- **Errors:** `401`, `403`, `404`

### `GET /api/orders/track/:orderNo`
- **Access:** Public
- **Path:** `orderNo`
- **Response:** `{ "orderNo", "status", "paymentStatus", "createdAt" }`
- **Privacy:** return no customer address, phone, email, or payment details
- **Errors:** `404`

### `GET /api/admin/orders`
- **Access:** Active admin
- **Query:** `status`, `paymentStatus`, `page`, `pageSize`
- **Response:** paginated admin order list
- **Errors:** `401`, `403`

### `PUT /api/admin/orders/:id/status`
- **Access:** Active admin
- **Payload:** `{ "status": "PROCESSING" }`
- **Validation:** status enum and allowed transition
- **Response:** `200` updated order
- **Errors:** `400`, `401`, `403`, `404`, `409`
- **Audit:** mutation must include before/after snapshots

## 6. Customer and Admin Endpoints

### `GET /api/admin/customers`
- **Access:** Active admin
- **Query:** `search`, `page`, `pageSize`
- **Response:** paginated active customer records without password hashes or TOTP secrets
- **Errors:** `401`, `403`

### `GET /api/admin/stats`
- **Access:** Active admin
- **Response:** whole-LKR revenue, order count, customer count, and product count
- **Behavior:** use database aggregations rather than loading records and calculating in loops
- **Errors:** `401`, `403`

### `GET /api/admin/audit-logs`
- **Access:** Active admin
- **Query:** `actorId`, `resourceType`, `action`, `page`, `pageSize`
- **Response:** paginated privacy-safe audit records
- **Errors:** `401`, `403`

## 7. PayHere Payment Endpoint

### `POST /api/payments/payhere/notify`
- **Access:** PayHere server callback (webhook-signed via `md5sig`; never blocked by customer session auth middleware)
- **Payload:** PayHere callback fields, including order reference and `md5sig`
- **Behavior:** verify server-side `md5sig` using environment-provided merchant configuration
- **Response:** HTTP success or rejection response accepted by PayHere
- **Errors:** signature mismatch must fail closed
- **Idempotency:** repeated callbacks must not duplicate stock, payment, or order mutations
- **Privacy:** payment callback data must not include or log card details, IP address, or user-agent values

PayHere checkout creation must occur in a server action or protected Route Handler before redirect. Hosted Checkout must receive only allowed merchant, order, amount, and customer parameters.

## 8. Standard Error Shape

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Safe user-facing message",
    "fields": {
      "email": "Valid email is required"
    }
  }
}
```

Error responses must not expose passwords, hashes, tokens, TOTP secrets, stack traces, SQL details, or environment variables.
