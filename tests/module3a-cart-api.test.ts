// This suite validates Module 3A cart Zod schemas, server-side stock/price validation, and DB cart routes.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

// This mock set isolates Prisma variant/cart queries and user session guards.
const mocks = vi.hoisted(() => ({
  variantFindMany: vi.fn(),
  variantFindUnique: vi.fn(),
  cartFindMany: vi.fn(),
  cartFindUnique: vi.fn(),
  cartCount: vi.fn(),
  cartUpsert: vi.fn(),
  cartDeleteMany: vi.fn(),
  getCurrentUser: vi.fn(),
}));

// This mock redirects Prisma and session guard imports to deterministic unit test functions.
vi.mock("@/lib/prisma", () => ({
  prisma: {
    productVariant: {
      findMany: mocks.variantFindMany,
      findUnique: mocks.variantFindUnique,
    },
    cartItem: {
      findMany: mocks.cartFindMany,
      findUnique: mocks.cartFindUnique,
      count: mocks.cartCount,
      upsert: mocks.cartUpsert,
      deleteMany: mocks.cartDeleteMany,
    },
  },
}));
vi.mock("@/server/guards", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));

// This helper creates a JSON POST request for the cart validation endpoint.
const validateRequest = (body: unknown, origin?: string) =>
  new Request("http://localhost/api/cart/validate", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(origin ? { origin } : {}),
    },
    body: JSON.stringify(body),
  });

// This fixture factory constructs a storefront-safe Prisma variant record.
const makeVariant = (overrides: Record<string, unknown> = {}) => ({
  id: "var_cotton_m",
  size: "M",
  sku: "TEE-M",
  priceLkr: 4500,
  stock: 5,
  isActive: true,
  product: {
    id: "prod_1",
    slug: "cotton-tee",
    name: "Cotton Tee",
    category: "TSHIRTS",
    gender: "UNISEX",
    image: "/images/products/tee.jpg",
    images: ["/images/products/tee.jpg"],
    priceLkr: 4500,
    isActive: true,
  },
  ...overrides,
});

// This setup resets all mocks before each test case.
beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentUser.mockResolvedValue(null);
  mocks.variantFindMany.mockResolvedValue([]);
  mocks.cartFindMany.mockResolvedValue([]);
});

describe("Module 3A cart validation schema and client sanitizer", () => {
  // This case rejects unexpected tampered fields, invalid quantities, duplicates, and oversized carts.
  it("rejects tampered fields, invalid quantities, duplicate variantIds, and oversized payloads", async () => {
    const { cartItemInputSchema, cartValidateSchema } = await import("@/server/validations/cart");

    expect(cartItemInputSchema.safeParse({ variantId: "var_1", quantity: 2, priceLkr: 1 }).success).toBe(false);
    expect(cartItemInputSchema.safeParse({ variantId: "var_1", quantity: 2, role: "ADMIN" }).success).toBe(false);
    expect(cartValidateSchema.safeParse({ items: [{ variantId: "var_1", quantity: 1 }], total: 100 }).success).toBe(false);
    expect(cartValidateSchema.safeParse({ items: [{ variantId: "var_1", quantity: 1 }], subtotal: 100 }).success).toBe(false);

    expect(cartItemInputSchema.safeParse({ variantId: "var_1", quantity: 0 }).success).toBe(false);
    expect(cartItemInputSchema.safeParse({ variantId: "var_1", quantity: -2 }).success).toBe(false);
    expect(cartItemInputSchema.safeParse({ variantId: "var_1", quantity: 1.5 }).success).toBe(false);
    expect(cartItemInputSchema.safeParse({ variantId: "var_1", quantity: 100 }).success).toBe(false);
    expect(cartItemInputSchema.safeParse({ variantId: "  ", quantity: 1 }).success).toBe(false);

    expect(
      cartValidateSchema.safeParse({
        items: [
          { variantId: "var_1", quantity: 1 },
          { variantId: "var_1", quantity: 2 },
        ],
      }).success,
    ).toBe(false);

    const tooManyItems = Array.from({ length: 51 }, (_, index) => ({ variantId: `var_${index}`, quantity: 1 }));
    expect(cartValidateSchema.safeParse({ items: tooManyItems }).success).toBe(false);
  });

  // This case verifies client cart storage sanitization strips untrusted fields and recovers cleanly.
  it("sanitizes stored cart data to only variantId and bounded whole quantity", async () => {
    const { sanitizeStoredCart } = await import("@/lib/cart");
    const cleaned = sanitizeStoredCart([
      { variantId: "var_1", quantity: 2, priceLkr: 1, token: "secret" },
      { variantId: "var_1", quantity: 3 },
      { variantId: "bad id!", quantity: 1 },
      { variantId: "var_2", quantity: -4 },
      null,
    ]);
    expect(cleaned).toEqual([{ variantId: "var_1", quantity: 5 }]);
    expect(sanitizeStoredCart("corrupt-data")).toEqual([]);
  });
});

describe("Module 3A POST /api/cart/validate", () => {
  // This case confirms server-computed whole-LKR totals with zero shipping and explicit Prisma select.
  it("recomputes whole-LKR line totals and subtotal strictly from PostgreSQL records", async () => {
    const variantA = makeVariant({ id: "var_a", priceLkr: 4500, stock: 10, product: { ...makeVariant().product, priceLkr: 4500 } });
    const variantB = makeVariant({ id: "var_b", size: "L", sku: "SHIRT-L", priceLkr: 6200, stock: 4, product: { ...makeVariant().product, id: "prod_2", slug: "linen-shirt", name: "Linen Shirt", priceLkr: 6200 } });
    mocks.variantFindMany.mockResolvedValue([variantA, variantB]);

    const { POST } = await import("@/app/api/cart/validate/route");
    const response = await POST(
      validateRequest({
        items: [
          { variantId: "var_a", quantity: 2 },
          { variantId: "var_b", quantity: 3 },
        ],
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toMatchObject({
      itemCount: 5,
      subtotalLkr: 4500 * 2 + 6200 * 3,
      shippingLkr: 0,
      totalLkr: 4500 * 2 + 6200 * 3,
      isValid: true,
      hasIssues: false,
    });
    expect(mocks.variantFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          id: true,
          stock: true,
          isActive: true,
          product: expect.objectContaining({ select: expect.objectContaining({ isActive: true, priceLkr: true }) }),
        }),
      }),
    );
  });

  // This case rejects tampered priceLkr or total fields in the request body with 400.
  it("rejects client-submitted priceLkr or total fields with 400", async () => {
    const { POST } = await import("@/app/api/cart/validate/route");
    const response = await POST(
      validateRequest({
        items: [{ variantId: "var_a", quantity: 1, priceLkr: 10 }],
      }),
    );
    expect(response.status).toBe(400);
    expect(mocks.variantFindMany).not.toHaveBeenCalled();
  });

  // This case flags archived/inactive products, missing variants, and out-of-stock items clearly.
  it("flags missing, archived/inactive, and out-of-stock variants as unavailable", async () => {
    const archivedProductVariant = makeVariant({
      id: "var_archived",
      stock: 10,
      product: { ...makeVariant().product, isActive: false },
    });
    const inactiveVariant = makeVariant({ id: "var_inactive", isActive: false, stock: 10 });
    const outOfStockVariant = makeVariant({ id: "var_oos", stock: 0 });
    mocks.variantFindMany.mockResolvedValue([archivedProductVariant, inactiveVariant, outOfStockVariant]);

    const { POST } = await import("@/app/api/cart/validate/route");
    const response = await POST(
      validateRequest({
        items: [
          { variantId: "var_missing", quantity: 1 },
          { variantId: "var_archived", quantity: 2 },
          { variantId: "var_inactive", quantity: 1 },
          { variantId: "var_oos", quantity: 1 },
        ],
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.isValid).toBe(false);
    expect(body.data.hasIssues).toBe(true);
    expect(body.data.subtotalLkr).toBe(0);
    expect(body.data.items).toEqual([
      expect.objectContaining({ variantId: "var_missing", status: "MISSING", isValid: false, availableStock: 0, quantity: 0 }),
      expect.objectContaining({ variantId: "var_archived", status: "INACTIVE", isValid: false, availableStock: 0, quantity: 0, name: null }),
      expect.objectContaining({ variantId: "var_inactive", status: "INACTIVE", isValid: false, availableStock: 0, quantity: 0, name: null }),
      expect.objectContaining({ variantId: "var_oos", status: "OUT_OF_STOCK", isValid: false, availableStock: 0, quantity: 0 }),
    ]);
  });

  // This case flags requested quantities exceeding live stock with availableStock and clamped totals.
  it("flags insufficient stock with accurate availableStock and isValid false", async () => {
    mocks.variantFindMany.mockResolvedValue([makeVariant({ id: "var_low", stock: 3, priceLkr: 5000, product: { ...makeVariant().product, priceLkr: 5000 } })]);

    const { POST } = await import("@/app/api/cart/validate/route");
    const response = await POST(validateRequest({ items: [{ variantId: "var_low", quantity: 6 }] }));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.isValid).toBe(false);
    expect(body.data.hasIssues).toBe(true);
    expect(body.data.subtotalLkr).toBe(15000);
    expect(body.data.items[0]).toMatchObject({
      variantId: "var_low",
      status: "INSUFFICIENT_STOCK",
      requestedQuantity: 6,
      quantity: 3,
      availableStock: 3,
      lineTotalLkr: 15000,
      isValid: false,
    });
  });

  // This case rejects cross-origin requests with 403 before database queries run.
  it("rejects cross-origin POST requests with 403", async () => {
    const { POST } = await import("@/app/api/cart/validate/route");
    const response = await POST(validateRequest({ items: [] }, "https://evil.example"));
    expect(response.status).toBe(403);
    expect(mocks.variantFindMany).not.toHaveBeenCalled();
  });
});

describe("Module 3A DB cart routes and privacy checks", () => {
  // This case validates PUT /api/cart/items stock enforcement and authenticated DB upsert.
  it("enforces live stock on PUT /api/cart/items and persists authenticated customer items", async () => {
    const { PUT } = await import("@/app/api/cart/items/route");

    // Cross-origin request is rejected immediately.
    const cross = await PUT(new Request("http://localhost/api/cart/items", {
      method: "PUT",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ variantId: "var_1", quantity: 1 }),
    }));
    expect(cross.status).toBe(403);

    // Insufficient stock returns 409 Conflict.
    mocks.variantFindUnique.mockResolvedValueOnce({ id: "var_1", stock: 2, isActive: true, product: { isActive: true } });
    const conflict = await PUT(new Request("http://localhost/api/cart/items", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ variantId: "var_1", quantity: 4 }),
    }));
    expect(conflict.status).toBe(409);

    // Valid authenticated update upserts CartItem and returns resolved server totals.
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "user_1", role: "CUSTOMER", isActive: true });
    mocks.variantFindUnique.mockResolvedValueOnce({ id: "var_1", stock: 5, isActive: true, product: { isActive: true } });
    mocks.cartFindUnique.mockResolvedValueOnce(null);
    mocks.cartCount.mockResolvedValueOnce(0);
    mocks.cartUpsert.mockResolvedValueOnce({ id: "ci_1" });
    mocks.cartFindMany.mockResolvedValueOnce([{ variantId: "var_1", quantity: 2 }]);
    mocks.variantFindMany.mockResolvedValueOnce([makeVariant({ id: "var_1", stock: 5 })]);

    const okRes = await PUT(new Request("http://localhost/api/cart/items", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ variantId: "var_1", quantity: 2 }),
    }));
    expect(okRes.status).toBe(200);
    expect(mocks.cartUpsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_variantId: { userId: "user_1", variantId: "var_1" } },
    }));
    expect((await okRes.json()).data).toMatchObject({ source: "database", totalLkr: 9000, shippingLkr: 0 });
  });

  // This case verifies zero IP or User-Agent inspection across all Module 3A source files.
  it("contains zero IP address or User-Agent handling in Module 3A files", () => {
    const files = [
      "src/server/origin.ts",
      "src/server/validations/cart.ts",
      "src/server/cart.ts",
      "src/app/api/cart/route.ts",
      "src/app/api/cart/validate/route.ts",
      "src/app/api/cart/items/route.ts",
      "src/app/api/cart/items/[variantId]/route.ts",
      "src/lib/cart.ts",
      "src/components/cart/CartProvider.tsx",
    ];
    const forbidden = /x-forwarded-for|x-real-ip|user-agent|req\.ip/i;
    for (const file of files) {
      const source = readFileSync(resolve(process.cwd(), file), "utf8");
      expect(forbidden.test(source), `${file} must not inspect IP or User-Agent`).toBe(false);
    }
  });
});
