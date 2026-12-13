# Lumora E-Commerce — Database Schema Specification

## 1. Database and Naming
- **Database:** PostgreSQL
- **ORM:** Prisma ORM
- **Schema:** `prisma/schema.prisma`
- **Primary identifiers:** `String` CUID fields unless a model specifically requires a public order number.
- **Currency:** `priceLkr` and `totalLkr` are `Int` whole-LKR values.
- **Cart:** Keep cart data server-derived or in a secure browser state. There is no separate Express/MongoDB database.
- **Privacy:** Models must not contain IP address or user-agent fields.

## 2. Enums

```prisma
enum UserRole {
  CUSTOMER
  ADMIN
}

enum Gender {
  MEN
  WOMEN
  UNISEX
}

enum Category {
  TSHIRTS
  SHIRTS
  DRESSES
  PANTS
  HOODIES
  OUTERWEAR
}

enum Size {
  XS
  S
  M
  L
  XL
  XXL
}

enum OrderStatus {
  PENDING
  PROCESSING
  SHIPPED
  DELIVERED
  CANCELLED
}

enum PaymentMethod {
  COD
  PAYHERE
}

enum PaymentStatus {
  UNPAID
  PAID
  FAILED
}
```

## 3. User

```prisma
model User {
  id                  String          @id @default(cuid())
  name                String
  email               String          @unique
  passwordHash        String
  role                UserRole        @default(CUSTOMER)
  isActive            Boolean         @default(true)
  failedLoginAttempts Int       @default(0)
  lockedUntil         DateTime?
  totpSecret          String?
  totpEnabled         Boolean         @default(false)
  createdAt           DateTime        @default(now())
  updatedAt           DateTime        @updatedAt
  orders              Order[]
  cartItems           CartItem[]
  auditLogs           AdminAuditLog[] @relation("AuditActor")
}
```

| Field | Prisma type | Constraints and purpose |
|---|---|---|
| `id` | `String` | Primary key |
| `name` | `String` | Customer or admin display name |
| `email` | `String` | Unique normalized login email |
| `passwordHash` | `String` | Argon2id password hash |
| `role` | `UserRole` | `CUSTOMER` or `ADMIN` |
| `isActive` | `Boolean` | Backend authorization is denied when false |
| `failedLoginAttempts` | `Int` | Incremented on failed admin login |
| `lockedUntil` | `DateTime?` | Account lock expires after 15 minutes |
| `totpSecret` | `String?` | Encrypted or otherwise protected TOTP secret |
| `totpEnabled` | `Boolean` | TOTP required for an enabled admin account |
| `createdAt` | `DateTime` | Account creation timestamp |
| `updatedAt` | `DateTime` | Updated on profile or security changes |

Relationships:
- `User` has many `Order` records.
- `User` is the optional customer on an order; guest orders are supported with `userId = null`.
- `User` has many `AdminAuditLog` records as `actor`.

## 4. Product

```prisma
model Product {
  id          String    @id @default(cuid())
  slug        String    @unique
  name        String
  description String
  category    Category
  gender      Gender
  image       String
  isActive    Boolean   @default(true)
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
  variants    ProductVariant[]
  orderItems  OrderItem[]
}
```

| Field | Prisma type | Constraints and purpose |
|---|---|---|
| `id` | `String` | Primary key |
| `slug` | `String` | Unique public identifier |
| `name` | `String` | Clothing product name |
| `description` | `String` | Product description |
| `category` | `Category` | One of the clothing-only categories |
| `gender` | `Gender` | `MEN`, `WOMEN`, or `UNISEX` |
| `image` | `String` | Image URL or storage key |
| `isActive` | `Boolean` | Controls storefront visibility |
| `createdAt` | `DateTime` | Product creation timestamp |
| `updatedAt` | `DateTime` | Product update timestamp |

Relationships:
- `Product` has many `ProductVariant` records.
- `Product` has many `OrderItem` records.

## 5. ProductVariant

```prisma
model ProductVariant {
  id         String      @id @default(cuid())
  productId  String
  size       Size
  priceLkr   Int
  stock      Int         @default(0)
  isActive   Boolean     @default(true)
  createdAt  DateTime    @default(now())
  updatedAt  DateTime    @updatedAt
  product    Product     @relation(fields: [productId], references: [id], onDelete: Cascade)
  cartItems  CartItem[]
  orderItems OrderItem[]

  @@unique([productId, size])
  @@index([productId])
}
```

| Field | Prisma type | Constraints and purpose |
|---|---|---|
| `id` | `String` | Primary key used by cart and checkout |
| `productId` | `String` | Foreign key to `Product` |
| `size` | `Size` | One of `XS` through `XXL` |
| `priceLkr` | `Int` | Whole-LKR server-authoritative price |
| `stock` | `Int` | Available inventory for this size |
| `isActive` | `Boolean` | Variant visibility and purchasability |
| `createdAt` | `DateTime` | Variant creation timestamp |
| `updatedAt` | `DateTime` | Variant update timestamp |

Relationships:
- Many `ProductVariant` records belong to one `Product`.
- Many `OrderItem` records reference one `ProductVariant`.

## 6. Cart

A cart may use an authenticated database model or an in-memory secure browser state. The cart must not be used as a source of server-authoritative price or stock.

```prisma
model CartItem {
  id        String   @id @default(cuid())
  userId    String
  variantId String
  quantity  Int
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  variant   ProductVariant @relation(fields: [variantId], references: [id], onDelete: Cascade)

  @@unique([userId, variantId])
  @@index([userId])
}
```

| Field | Prisma type | Constraints and purpose |
|---|---|---|
| `id` | `String` | Primary key |
| `userId` | `String` | Owner foreign key |
| `variantId` | `String` | Selected clothing size variant |
| `quantity` | `Int` | Positive requested quantity |

Guest carts may remain in secure browser state, but checkout must revalidate every variant server-side.

## 7. Order

```prisma
model Order {
  id            String        @id @default(cuid())
  orderNo       String        @unique
  userId        String?
  customerName  String
  email         String
  phone         String
  address       String
  city          String
  totalLkr      Int
  status        OrderStatus   @default(PENDING)
  paymentMethod PaymentMethod
  paymentStatus PaymentStatus @default(UNPAID)
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt
  user          User?         @relation(fields: [userId], references: [id], onDelete: SetNull)
  items         OrderItem[]
}
```

| Field | Prisma type | Constraints and purpose |
|---|---|---|
| `id` | `String` | Primary key |
| `orderNo` | `String` | Public tracking identifier |
| `userId` | `String?` | Optional customer owner |
| `customerName` | `String` | Customer checkout name |
| `email` | `String` | Customer or guest email |
| `phone` | `String` | Contact phone |
| `address` | `String` | Delivery address |
| `city` | `String` | Delivery city |
| `totalLkr` | `Int` | Server-calculated item subtotal |
| `status` | `OrderStatus` | Fulfillment status |
| `paymentMethod` | `PaymentMethod` | `COD` or `PAYHERE` |
| `paymentStatus` | `PaymentStatus` | `UNPAID`, `PAID`, or `FAILED` |
| `createdAt` | `DateTime` | Order creation timestamp |
| `updatedAt` | `DateTime` | Status/payment update timestamp |

Relationships:
- `Order` belongs to zero or one `User`.
- `Order` has many `OrderItem` records.

## 8. OrderItem

```prisma
model OrderItem {
  id        String   @id @default(cuid())
  orderId   String
  productId String
  variantId String
  name      String
  size      Size
  priceLkr  Int
  quantity  Int
  order     Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
  product   Product  @relation(fields: [productId], references: [id], onDelete: Restrict)
  variant   ProductVariant @relation(fields: [variantId], references: [id], onDelete: Restrict)

  @@index([orderId])
  @@index([variantId])
}
```

| Field | Prisma type | Constraints and purpose |
|---|---|---|
| `id` | `String` | Primary key |
| `orderId` | `String` | Parent order |
| `productId` | `String` | Product snapshot reference |
| `variantId` | `String` | Size variant snapshot reference |
| `name` | `String` | Product name copied at purchase |
| `size` | `Size` | Size copied at purchase |
| `priceLkr` | `Int` | Server-confirmed whole-LKR price at purchase |
| `quantity` | `Int` | Purchased quantity |

## 9. AdminAuditLog

```prisma
model AdminAuditLog {
  id           String   @id @default(cuid())
  actorId      String
  action       String
  resourceType String
  resourceId   String?
  before       Json?
  after        Json?
  createdAt    DateTime @default(now())
  actor        User     @relation("AuditActor", fields: [actorId], references: [id], onDelete: Restrict)

  @@index([actorId])
  @@index([resourceType, resourceId])
  @@index([createdAt])
}
```

| Field | Prisma type | Constraints and purpose |
|---|---|---|
| `id` | `String` | Primary key |
| `actorId` | `String` | Admin who attempted or performed the action |
| `action` | `String` | Login success/failure or mutation action name |
| `resourceType` | `String` | Affected resource category |
| `resourceId` | `String?` | Affected resource ID |
| `before` | `Json?` | Before snapshot without secrets or privacy metadata |
| `after` | `Json?` | After snapshot without secrets or privacy metadata |
| `createdAt` | `DateTime` | Audit event timestamp |

The model and snapshots must not include IP address, `x-forwarded-for`, `req.ip`, user-agent, cookie, password hash, or TOTP secret values.

## 10. Transaction Requirements
- Order creation and every stock decrement must execute in one `prisma.$transaction()`.
- Variant stock must be checked and decremented atomically.
- Concurrent checkout must not allow stock to fall below zero.
- A transaction failure must roll back order items and all stock changes.
- Payment callback processing must use an idempotent transaction keyed by order ID or PayHere reference.
