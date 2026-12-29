// This suite validates Module 2A product schemas and mocked public/admin product endpoints.
import { beforeEach, describe, expect, it, vi } from "vitest";

// This mock set isolates Prisma transactions, backend guards, and audit writes.
const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  count: vi.fn(),
  create: vi.fn(),
  findUnique: vi.fn(),
  findUniqueOrThrow: vi.fn(),
  variantUpsert: vi.fn(),
  variantUpdateMany: vi.fn(),
  transaction: vi.fn(),
  requireAdmin: vi.fn(),
  audit: vi.fn(),
}));

// This mock redirects database and authorization calls to deterministic test functions.
vi.mock("@/lib/prisma", () => ({ prisma: {
  product: { findMany: mocks.findMany, count: mocks.count, create: mocks.create, findUnique: mocks.findUnique, findUniqueOrThrow: mocks.findUniqueOrThrow },
  productVariant: { upsert: mocks.variantUpsert, updateMany: mocks.variantUpdateMany },
  $transaction: mocks.transaction,
} }));
vi.mock("@/server/guards", () => ({
  requireAdmin: mocks.requireAdmin,
  UnauthorizedError: class UnauthorizedError extends Error {},
  ForbiddenError: class ForbiddenError extends Error {},
}));
vi.mock("@/server/audit", () => ({ writeAdminAuditLog: mocks.audit }));

// This fixture provides a valid strict admin product payload with two size variants.
const validPayload = {
  name: "Cotton Tee",
  slug: "cotton-tee",
  description: "A soft everyday cotton shirt.",
  priceLkr: 4500,
  category: "TSHIRTS",
  gender: "UNISEX",
  images: ["/images/products/adults-plain-cotton-tshirt-2-pack-teal.jpg"],
  isFeatured: true,
  isActive: true,
  variants: [
    { size: "S", sku: "TEE-S", stock: 8 },
    { size: "M", sku: "TEE-M", stock: 5 },
  ],
};

// This helper builds JSON requests for product route handlers.
const postRequest = (body: unknown) => new Request("http://localhost/api/admin/products", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

// This setup resets mocks and supplies an authorized admin and transactional Prisma client.
beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue({ id: "admin-1", role: "ADMIN", isActive: true, totpEnabled: true });
  mocks.audit.mockResolvedValue(undefined);
  mocks.findMany.mockResolvedValue([]);
  mocks.count.mockResolvedValue(0);
  mocks.create.mockResolvedValue({ id: "product-1", ...validPayload });
  mocks.transaction.mockImplementation((callback: (transaction: unknown) => unknown) => callback({
    product: { create: mocks.create, update: vi.fn(), findUniqueOrThrow: mocks.findUniqueOrThrow },
    productVariant: { upsert: mocks.variantUpsert, updateMany: mocks.variantUpdateMany },
  }));
});

// This group verifies strict product and catalog query validation.
describe("Module 2A product API", () => {
  it("accepts valid catalog filters and rejects invalid query values", async () => {
    const { catalogQuerySchema } = await import("@/server/validations/product");
    expect(catalogQuerySchema.parse({ gender: "MEN", category: "SHIRTS", size: "M", sort: "price_asc", page: "2", limit: "8" })).toMatchObject({ page: 2, limit: 8, sort: "price_asc" });
    expect(catalogQuerySchema.safeParse({ sort: "cheap", unexpected: "x" }).success).toBe(false);
  });

  // This case rejects fractional or negative prices and repeated sizes in admin payloads.
  it("rejects fractional and negative prices plus duplicate variant sizes", async () => {
    const { createProductSchema } = await import("@/server/validations/product");
    expect(createProductSchema.safeParse({ ...validPayload, priceLkr: 4500.5 }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...validPayload, priceLkr: -1 }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...validPayload, variants: [validPayload.variants[0], { size: "S", sku: "TEE-S2", stock: 3 }] }).success).toBe(false);
  });

  // This case checks active product filtering, in-stock size constraints, sorting, and pagination.
  it("filters public catalog products by gender, size, search, order, and page", async () => {
    const product = { id: "product-1", slug: "cotton-tee", variants: [{ size: "M", stock: 4 }] };
    mocks.findMany.mockResolvedValue([product]);
    mocks.count.mockResolvedValue(9);
    const { GET } = await import("@/app/api/products/route");
    const response = await GET(new Request("http://localhost/api/products?gender=MEN&size=M&search=shirt&sort=price_asc&page=2&limit=4"));
    expect(response.status).toBe(200);
    expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        isActive: true,
        gender: "MEN",
        variants: { some: { size: "M", stock: { gt: 0 }, isActive: true } },
        OR: [
          { name: { contains: "shirt", mode: "insensitive" } },
          { description: { contains: "shirt", mode: "insensitive" } },
        ],
      }),
      orderBy: { priceLkr: "asc" },
      skip: 4,
      take: 4,
    }));
    expect(await response.json()).toMatchObject({ data: { items: [product], page: 2, limit: 4, total: 9 } });
  });

  // This case checks admin authorization, nested transactional creation, and audit logging.
  it("creates a product with nested variants and writes PRODUCT_CREATED audit", async () => {
    const { POST } = await import("@/app/api/admin/products/route");
    const response = await POST(postRequest(validPayload));
    expect(response.status).toBe(201);
    expect(mocks.requireAdmin).toHaveBeenCalledOnce();
    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      image: validPayload.images[0],
      images: validPayload.images,
      variants: { create: [
        { ...validPayload.variants[0], priceLkr: validPayload.priceLkr },
        { ...validPayload.variants[1], priceLkr: validPayload.priceLkr },
      ] },
    }) }));
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ adminId: "admin-1", action: "PRODUCT_CREATED", entityType: "Product", entityId: "product-1" }), expect.anything());
  });
});
