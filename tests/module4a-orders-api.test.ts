// This suite validates Module 4A order Zod schemas, atomic stock-decrement transactions, IDOR protection, and admin RBAC/audit.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// This hoisted mock set isolates Prisma transactions, session guards, and audit logging.
const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  variantFindMany: vi.fn(),
  variantUpdateMany: vi.fn(),
  orderCreate: vi.fn(),
  orderFindMany: vi.fn(),
  orderCount: vi.fn(),
  orderFindFirst: vi.fn(),
  orderFindUnique: vi.fn(),
  orderUpdate: vi.fn(),
  cartDeleteMany: vi.fn(),
  auditCreate: vi.fn(),
  getCurrentUser: vi.fn(),
  requireAdmin: vi.fn(),
}));

// These error classes match the real server guard error types for 401/403 mapping.
const guardErrors = vi.hoisted(() => ({
  UnauthorizedError: class UnauthorizedError extends Error {
    constructor(message = "Authentication required.") {
      super(message);
      this.name = "UnauthorizedError";
    }
  },
  ForbiddenError: class ForbiddenError extends Error {
    constructor(message = "Forbidden.") {
      super(message);
      this.name = "ForbiddenError";
    }
  },
}));

// This mock routes Prisma operations and interactive transactions to deterministic spies.
vi.mock("@/lib/prisma", () => {
  const tx = {
    productVariant: {
      findMany: mocks.variantFindMany,
      updateMany: mocks.variantUpdateMany,
    },
    order: {
      create: mocks.orderCreate,
      findUnique: mocks.orderFindUnique,
      update: mocks.orderUpdate,
    },
    cartItem: {
      deleteMany: mocks.cartDeleteMany,
    },
    adminAuditLog: {
      create: mocks.auditCreate,
    },
  };
  return {
    prisma: {
      $transaction: mocks.transaction.mockImplementation(async (callback: (client: typeof tx) => unknown) => callback(tx)),
      order: {
        findMany: mocks.orderFindMany,
        count: mocks.orderCount,
        findFirst: mocks.orderFindFirst,
        findUnique: mocks.orderFindUnique,
      },
    },
  };
});

// This mock redirects backend auth and admin guards to deterministic stubs.
vi.mock("@/server/guards", () => ({
  getCurrentUser: mocks.getCurrentUser,
  requireAdmin: mocks.requireAdmin,
  UnauthorizedError: guardErrors.UnauthorizedError,
  ForbiddenError: guardErrors.ForbiddenError,
}));

// This fixture defines a valid customer checkout payload.
const validOrderPayload = {
  items: [{ variantId: "var_tee_m", quantity: 2 }],
  customer: {
    name: "Nadia Perera",
    email: "nadia@example.com",
    phone: "+94771234567",
    address: "42 Galle Road, Colombo 03",
    city: "Colombo",
  },
  paymentMethod: "COD" as const,
};

// This helper creates a JSON POST/PUT Request for route handler tests.
const jsonRequest = (url: string, method: string, body: unknown, origin?: string) =>
  new Request(url, {
    method,
    headers: {
      "content-type": "application/json",
      ...(origin ? { origin } : {}),
    },
    body: JSON.stringify(body),
  });

// This fixture builds a DB variant record for atomic order creation tests.
const makeDbVariant = (overrides: Record<string, unknown> = {}) => ({
  id: "var_tee_m",
  productId: "prod_1",
  size: "M",
  sku: "TEE-M",
  priceLkr: 4500,
  stock: 5,
  isActive: true,
  product: {
    id: "prod_1",
    name: "Cotton Tee",
    priceLkr: 4500,
    isActive: true,
  },
  ...overrides,
});

// This setup resets all spies before each test case.
beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentUser.mockResolvedValue(null);
  mocks.requireAdmin.mockResolvedValue({ id: "admin_1", role: "ADMIN", isActive: true, totpEnabled: true });
  mocks.variantFindMany.mockResolvedValue([]);
  mocks.variantUpdateMany.mockResolvedValue({ count: 1 });
  mocks.cartDeleteMany.mockResolvedValue({ count: 1 });
  mocks.auditCreate.mockResolvedValue({ id: "audit_1" });
});

describe("Module 4A strict order Zod validation", () => {
  // This case rejects tampered pricing, status, userId, role, invalid quantities, and duplicate variantIds.
  it("rejects tampered fields, invalid quantities, unsupported payment methods, and duplicate variantIds", async () => {
    const { createOrderSchema, adminUpdateOrderStatusSchema } = await import("@/server/validations/order");

    expect(createOrderSchema.safeParse({ ...validOrderPayload, priceLkr: 1 }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderPayload, subtotalLkr: 1 }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderPayload, shippingLkr: 0 }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderPayload, totalLkr: 1 }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderPayload, status: "DELIVERED" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderPayload, paymentStatus: "PAID" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderPayload, userId: "victim_user" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderPayload, role: "ADMIN" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderPayload, paymentMethod: "CARD" }).success).toBe(false);

    expect(createOrderSchema.safeParse({ ...validOrderPayload, items: [{ variantId: "var_1", quantity: 0 }] }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderPayload, items: [{ variantId: "var_1", quantity: -1 }] }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderPayload, items: [{ variantId: "var_1", quantity: 1.5 }] }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderPayload, items: [{ variantId: "var_1", quantity: 100 }] }).success).toBe(false);
    expect(
      createOrderSchema.safeParse({
        ...validOrderPayload,
        items: [
          { variantId: "var_1", quantity: 1 },
          { variantId: "var_1", quantity: 2 },
        ],
      }).success,
    ).toBe(false);

    expect(adminUpdateOrderStatusSchema.safeParse({ status: "PROCESSING", totalLkr: 1 }).success).toBe(false);
    expect(adminUpdateOrderStatusSchema.safeParse({ status: "INVALID" }).success).toBe(false);
    expect(adminUpdateOrderStatusSchema.safeParse({ status: "PROCESSING" }).success).toBe(true);
  });
});

describe("Module 4A POST /api/orders atomic stock decrement & server totals", () => {
  // This case verifies unauthenticated order creation returns 401 before payload validation or stock queries.
  it("returns 401 and does not run $transaction or touch stock when unauthenticated", async () => {
    const { POST } = await import("@/app/api/orders/route");

    const validRes = await POST(jsonRequest("http://localhost/api/orders", "POST", validOrderPayload));
    expect(validRes.status).toBe(401);
    expect((await validRes.json()).error?.code).toBe("UNAUTHORIZED");

    // Malformed payloads from unauthenticated callers also fail closed with 401 before validation.
    const invalidRes = await POST(jsonRequest("http://localhost/api/orders", "POST", { items: [] }));
    expect(invalidRes.status).toBe(401);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.variantFindMany).not.toHaveBeenCalled();
    expect(mocks.variantUpdateMany).not.toHaveBeenCalled();
    expect(mocks.orderCreate).not.toHaveBeenCalled();
    expect(mocks.cartDeleteMany).not.toHaveBeenCalled();
  });

  // This case verifies server-computed whole-LKR totals inside $transaction, snapshots, and cart cleanup.
  it("computes whole-LKR totals strictly from DB inside $transaction and clears authenticated cart items", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "cust_1", role: "CUSTOMER", isActive: true });
    mocks.variantFindMany.mockResolvedValueOnce([makeDbVariant({ id: "var_tee_m", priceLkr: 4500, stock: 5 })]);
    mocks.variantUpdateMany.mockResolvedValueOnce({ count: 1 });
    mocks.orderCreate.mockResolvedValueOnce({
      id: "ord_1",
      orderNo: "LUM-20261229-ABCD1234",
      userId: "cust_1",
      customerName: validOrderPayload.customer.name,
      email: validOrderPayload.customer.email,
      phone: validOrderPayload.customer.phone,
      address: validOrderPayload.customer.address,
      city: validOrderPayload.customer.city,
      totalLkr: 9000,
      status: "PENDING",
      paymentMethod: "COD",
      paymentStatus: "UNPAID",
      createdAt: new Date("2026-12-29T10:00:00Z"),
      updatedAt: new Date("2026-12-29T10:00:00Z"),
      items: [
        {
          id: "oi_1",
          productId: "prod_1",
          variantId: "var_tee_m",
          name: "Cotton Tee",
          size: "M",
          priceLkr: 4500,
          quantity: 2,
        },
      ],
    });

    const { POST } = await import("@/app/api/orders/route");
    const response = await POST(jsonRequest("http://localhost/api/orders", "POST", validOrderPayload));

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toMatchObject({
      id: "ord_1",
      userId: "cust_1",
      subtotalLkr: 9000,
      shippingLkr: 0,
      totalLkr: 9000,
      status: "PENDING",
      paymentMethod: "COD",
      paymentStatus: "UNPAID",
    });
    expect(body.data.items[0]).toMatchObject({
      name: "Cotton Tee",
      size: "M",
      priceLkr: 4500,
      quantity: 2,
      lineTotalLkr: 9000,
    });
    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.variantUpdateMany).toHaveBeenCalledWith({
      where: { id: "var_tee_m", isActive: true, stock: { gte: 2 } },
      data: { stock: { decrement: 2 } },
    });
    expect(mocks.cartDeleteMany).toHaveBeenCalledWith({
      where: { userId: "cust_1", variantId: { in: ["var_tee_m"] } },
    });
  });

  // This case verifies concurrent overselling race (updateMany count: 0) aborts with 409 Conflict.
  it("returns 409 Conflict and rolls back without creating an order when stock decrement fails", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "cust_1", role: "CUSTOMER", isActive: true });
    mocks.variantFindMany.mockResolvedValueOnce([makeDbVariant({ id: "var_tee_m", stock: 1 })]);
    mocks.variantUpdateMany.mockResolvedValueOnce({ count: 0 });

    const { POST } = await import("@/app/api/orders/route");
    const response = await POST(jsonRequest("http://localhost/api/orders", "POST", validOrderPayload));

    expect(response.status).toBe(409);
    expect(mocks.orderCreate).not.toHaveBeenCalled();
    expect(mocks.cartDeleteMany).not.toHaveBeenCalled();
  });

  // This case verifies concurrent Promise.all checkout attempts for the final unit allow only one 201 and reject the second with 409.
  it("prevents overselling under concurrent Promise.all order attempts for the final stock unit", async () => {
    let availableStock = 1;
    const singleUnitPayload = {
      ...validOrderPayload,
      items: [{ variantId: "var_tee_m", quantity: 1 }],
    };

    mocks.getCurrentUser.mockResolvedValue({ id: "cust_1", role: "CUSTOMER", isActive: true });
    mocks.variantFindMany.mockImplementation(async () => [
      makeDbVariant({ id: "var_tee_m", priceLkr: 4500, stock: availableStock }),
    ]);
    mocks.variantUpdateMany.mockImplementation(async ({ where, data }: { where: { stock: { gte: number } }; data: { stock: { decrement: number } } }) => {
      // This conditional guard models PostgreSQL's atomic WHERE stock >= quantity decrement check.
      if (availableStock >= where.stock.gte) {
        availableStock -= data.stock.decrement;
        return { count: 1 };
      }
      return { count: 0 };
    });
    mocks.orderCreate.mockResolvedValueOnce({
      id: "ord_race_1",
      orderNo: "LUM-20261229-RACE0001",
      userId: "cust_1",
      customerName: singleUnitPayload.customer.name,
      email: singleUnitPayload.customer.email,
      phone: singleUnitPayload.customer.phone,
      address: singleUnitPayload.customer.address,
      city: singleUnitPayload.customer.city,
      totalLkr: 4500,
      status: "PENDING",
      paymentMethod: "COD",
      paymentStatus: "UNPAID",
      createdAt: new Date("2026-12-29T10:00:00Z"),
      updatedAt: new Date("2026-12-29T10:00:00Z"),
      items: [
        {
          id: "oi_race_1",
          productId: "prod_1",
          variantId: "var_tee_m",
          name: "Cotton Tee",
          size: "M",
          priceLkr: 4500,
          quantity: 1,
        },
      ],
    });

    const { POST } = await import("@/app/api/orders/route");
    const [firstResponse, secondResponse] = await Promise.all([
      POST(jsonRequest("http://localhost/api/orders", "POST", singleUnitPayload)),
      POST(jsonRequest("http://localhost/api/orders", "POST", singleUnitPayload)),
    ]);

    const statuses = [firstResponse.status, secondResponse.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
    expect(availableStock).toBe(0);
    expect(mocks.orderCreate).toHaveBeenCalledTimes(1);
  });

  // This case verifies missing or inactive products/variants are rejected cleanly with 404.
  it("rejects missing or inactive product variants with 404", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "cust_1", role: "CUSTOMER", isActive: true });
    mocks.variantFindMany.mockResolvedValueOnce([
      makeDbVariant({ id: "var_tee_m", product: { id: "prod_1", name: "Cotton Tee", priceLkr: 4500, isActive: false } }),
    ]);

    const { POST } = await import("@/app/api/orders/route");
    const response = await POST(jsonRequest("http://localhost/api/orders", "POST", validOrderPayload));

    expect(response.status).toBe(404);
    expect(mocks.variantUpdateMany).not.toHaveBeenCalled();
    expect(mocks.orderCreate).not.toHaveBeenCalled();
  });

  // This case rejects cross-origin order creation requests with 403 before touching the database.
  it("rejects cross-origin POST /api/orders with 403", async () => {
    const { POST } = await import("@/app/api/orders/route");
    const response = await POST(
      jsonRequest("http://localhost/api/orders", "POST", validOrderPayload, "https://evil.example"),
    );

    expect(response.status).toBe(403);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  // This case verifies Edge middleware redirects unauthenticated /checkout requests to /login?next=/checkout while leaving APIs unredirected.
  it("redirects unauthenticated /checkout requests to /login?next=/checkout without intercepting /api/orders or PayHere notify", async () => {
    const { config, middleware } = await import("@/middleware");

    expect(config.matcher).toContain("/checkout");
    expect(config.matcher).toContain("/checkout/:path*");

    const checkoutResponse = await middleware(new NextRequest("http://localhost:3000/checkout"));
    expect(checkoutResponse.status).toBe(307);
    const redirectTarget = new URL(checkoutResponse.headers.get("location") ?? "");
    expect(redirectTarget.pathname).toBe("/login");
    expect(redirectTarget.searchParams.get("next")).toBe("/checkout");

    const ordersApiResponse = await middleware(new NextRequest("http://localhost:3000/api/orders", { method: "POST" }));
    expect(ordersApiResponse.headers.get("location")).toBeNull();

    const webhookResponse = await middleware(
      new NextRequest("http://localhost:3000/api/payments/payhere/notify", { method: "POST" }),
    );
    expect(webhookResponse.headers.get("location")).toBeNull();
  });
});

describe("Module 4A customer order IDOR protection & public tracking", () => {
  // This case verifies unauthenticated order reads return 401 and customer A cannot access customer B's order (404).
  it("enforces 401 for unauthenticated reads and 404 IDOR scoping for another user's order", async () => {
    const { GET: listOrders } = await import("@/app/api/orders/route");
    const { GET: getOrderById } = await import("@/app/api/orders/[id]/route");

    // Unauthenticated requests return 401.
    expect((await listOrders(new Request("http://localhost/api/orders"))).status).toBe(401);
    expect((await getOrderById(new Request("http://localhost/api/orders/ord_b"), { params: Promise.resolve({ id: "ord_b" }) })).status).toBe(401);

    // Authenticated customer A requesting customer B's order scopes by userId: "cust_a" and returns 404.
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "cust_a", role: "CUSTOMER", isActive: true });
    mocks.orderFindFirst.mockResolvedValueOnce(null);

    const idorResponse = await getOrderById(new Request("http://localhost/api/orders/ord_b"), {
      params: Promise.resolve({ id: "ord_b" }),
    });
    expect(idorResponse.status).toBe(404);
    expect(mocks.orderFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "ord_b", userId: "cust_a" },
      }),
    );
  });

  // This case verifies public order tracking returns only non-PII fulfillment fields.
  it("returns only non-PII status fields on GET /api/orders/track/[orderNo]", async () => {
    mocks.orderFindUnique.mockResolvedValueOnce({
      orderNo: "LUM-20261229-ABCD1234",
      status: "SHIPPED",
      paymentStatus: "UNPAID",
      createdAt: new Date("2026-12-29T10:00:00Z"),
    });

    const { GET } = await import("@/app/api/orders/track/[orderNo]/route");
    const response = await GET(new Request("http://localhost/api/orders/track/LUM-20261229-ABCD1234"), {
      params: Promise.resolve({ orderNo: "LUM-20261229-ABCD1234" }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Object.keys(body.data).sort()).toEqual(["createdAt", "orderNo", "paymentStatus", "status"]);
  });
});

describe("Module 4A admin order routes, RBAC, status transitions & atomic audit", () => {
  // This case verifies admin routes enforce 401/403, cross-origin 403, valid transitions, and atomic audit logs.
  it("enforces admin RBAC, rejects invalid transitions, and audits valid transitions inside $transaction", async () => {
    const { GET: listAdminOrders } = await import("@/app/api/admin/orders/route");
    const { PUT: updateOrderStatus } = await import("@/app/api/admin/orders/[id]/status/route");

    // Unauthenticated admin list returns 401.
    mocks.requireAdmin.mockRejectedValueOnce(new guardErrors.UnauthorizedError());
    expect((await listAdminOrders(new Request("http://localhost/api/admin/orders"))).status).toBe(401);

    // Non-admin customer returns 403.
    mocks.requireAdmin.mockRejectedValueOnce(new guardErrors.ForbiddenError());
    expect((await listAdminOrders(new Request("http://localhost/api/admin/orders"))).status).toBe(403);

    // Cross-origin status mutation returns 403.
    const cross = await updateOrderStatus(
      jsonRequest("http://localhost/api/admin/orders/ord_1/status", "PUT", { status: "PROCESSING" }, "https://evil.example"),
      { params: Promise.resolve({ id: "ord_1" }) },
    );
    expect(cross.status).toBe(403);

    // Invalid lifecycle jump (PENDING -> DELIVERED) returns 409 Conflict without auditing.
    mocks.orderFindUnique.mockResolvedValueOnce({
      id: "ord_1",
      orderNo: "LUM-20261229-ABCD1234",
      status: "PENDING",
      paymentStatus: "UNPAID",
    });
    const invalidTransition = await updateOrderStatus(
      jsonRequest("http://localhost/api/admin/orders/ord_1/status", "PUT", { status: "DELIVERED" }),
      { params: Promise.resolve({ id: "ord_1" }) },
    );
    expect(invalidTransition.status).toBe(409);
    expect(mocks.orderUpdate).not.toHaveBeenCalled();
    expect(mocks.auditCreate).not.toHaveBeenCalled();

    // Valid transition (PENDING -> PROCESSING) updates order and writes privacy-safe audit log inside $transaction.
    mocks.orderFindUnique.mockResolvedValueOnce({
      id: "ord_1",
      orderNo: "LUM-20261229-ABCD1234",
      status: "PENDING",
      paymentStatus: "UNPAID",
    });
    mocks.orderUpdate.mockResolvedValueOnce({
      id: "ord_1",
      orderNo: "LUM-20261229-ABCD1234",
      userId: "cust_1",
      customerName: "Nadia Perera",
      email: "nadia@example.com",
      phone: "+94771234567",
      address: "42 Galle Road, Colombo 03",
      city: "Colombo",
      totalLkr: 9000,
      status: "PROCESSING",
      paymentMethod: "COD",
      paymentStatus: "UNPAID",
      createdAt: new Date("2026-12-29T10:00:00Z"),
      updatedAt: new Date("2026-12-29T11:00:00Z"),
      items: [],
    });

    const okUpdate = await updateOrderStatus(
      jsonRequest("http://localhost/api/admin/orders/ord_1/status", "PUT", { status: "PROCESSING" }),
      { params: Promise.resolve({ id: "ord_1" }) },
    );
    expect(okUpdate.status).toBe(200);
    expect((await okUpdate.json()).data).toMatchObject({ id: "ord_1", status: "PROCESSING" });
    expect(mocks.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          adminId: "admin_1",
          action: "ORDER_STATUS_UPDATED",
          resourceType: "Order",
          resourceId: "ord_1",
          before: {
            orderNo: "LUM-20261229-ABCD1234",
            status: "PENDING",
            paymentStatus: "UNPAID",
          },
          after: {
            orderNo: "LUM-20261229-ABCD1234",
            status: "PROCESSING",
            paymentStatus: "UNPAID",
          },
        }),
      }),
    );
  });

  // This static scan guarantees zero IP/User-Agent reading, zero $queryRawUnsafe, and zero localStorage auth.
  it("contains zero IP/User-Agent handling, raw unsafe SQL, or localStorage auth across Module 4A files", () => {
    const files = [
      "src/server/validations/order.ts",
      "src/server/orders.ts",
      "src/app/api/orders/route.ts",
      "src/app/api/orders/my/route.ts",
      "src/app/api/orders/[id]/route.ts",
      "src/app/api/orders/track/[orderNo]/route.ts",
      "src/app/api/admin/orders/route.ts",
      "src/app/api/admin/orders/[id]/route.ts",
      "src/app/api/admin/orders/[id]/status/route.ts",
    ];
    const forbidden = /x-forwarded-for|x-real-ip|user-agent|req\.ip|\$queryRawUnsafe|localStorage/i;
    for (const file of files) {
      const source = readFileSync(resolve(process.cwd(), file), "utf8");
      expect(forbidden.test(source), `${file} contains forbidden privacy/security pattern`).toBe(false);
    }
  });
});
