// This suite covers Module 2 hardening: image safety, bounds, pagination clamping, origin checks, and audit privacy.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/guards", () => ({
  requireAdmin: vi.fn(),
  UnauthorizedError: class UnauthorizedError extends Error {},
  ForbiddenError: class ForbiddenError extends Error {},
}));

// This fixture is a valid admin payload reused with targeted mutations.
const base = {
  name: "Tee", slug: "tee", description: "Soft tee", priceLkr: 4500, category: "TSHIRTS", gender: "UNISEX",
  images: ["/images/products/tee.jpg"], variants: [{ size: "M", sku: "TEE-M", stock: 3 }],
};

describe("Module 2 hardening", () => {
  // This case rejects unsafe image schemes and path traversal while allowing safe forms.
  it("accepts only /images paths and https image URLs", async () => {
    const { createProductSchema } = await import("@/server/validations/product");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "http://x.com/a.jpg", "/images/../secret.png", "//evil.com/a.jpg", "/etc/passwd"]) {
      expect(createProductSchema.safeParse({ ...base, images: [bad] }).success, bad).toBe(false);
    }
    expect(createProductSchema.safeParse({ ...base, images: ["https://cdn.example.com/a.jpg"] }).success).toBe(true);
  });

  // This case rejects mass-assignment fields, oversized prices, bad slugs, and bad stock.
  it("rejects extra fields, huge prices, bad slugs, and invalid stock", async () => {
    const { createProductSchema, updateProductSchema } = await import("@/server/validations/product");
    expect(createProductSchema.safeParse({ ...base, id: "x" }).success).toBe(false);
    expect(updateProductSchema.safeParse({ role: "ADMIN" }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...base, priceLkr: 1e12 }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...base, slug: "Bad Slug" }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...base, variants: [{ size: "M", sku: "A", stock: -1 }] }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...base, variants: [{ size: "M", sku: "A", stock: 1.5 }] }).success).toBe(false);
  });

  // This case clamps public pagination instead of allowing oversized queries.
  it("clamps public pagination", async () => {
    const { catalogQuerySchema } = await import("@/server/validations/product");
    expect(catalogQuerySchema.parse({ page: "0", limit: "500" })).toMatchObject({ page: 1, limit: 50 });
    expect(catalogQuerySchema.parse({ page: "abc", limit: "-3" })).toMatchObject({ page: 1, limit: 1 });
  });

  // This case rejects mismatched Origin headers and allows same-origin or absent ones.
  it("rejects cross-origin state-changing requests", async () => {
    const { rejectCrossOrigin } = await import("@/server/require-admin-api");
    const req = (origin?: string) => new Request("http://localhost/api/admin/products", { method: "POST", headers: origin ? { origin } : {} });
    expect(rejectCrossOrigin(req())).toBeNull();
    expect(rejectCrossOrigin(req("http://localhost"))).toBeNull();
    expect(rejectCrossOrigin(req("https://evil.example"))?.status).toBe(403);
  });

  // This case proves product descriptions are not mistaken for IP data while real IP keys are rejected.
  it("audit writer allows description but rejects ip and user-agent keys", async () => {
    const create = vi.fn().mockResolvedValue({});
    const { writeAdminAuditLog } = await import("@/server/audit");
    const client = { adminAuditLog: { create } } as never;
    await writeAdminAuditLog({ action: "PRODUCT_CREATED", entityType: "Product", details: { description: "x", variants: [{ size: "M" }] } }, client);
    expect(create).toHaveBeenCalledOnce();
    await expect(writeAdminAuditLog({ action: "A", entityType: "P", details: { ip: "1.1.1.1" } }, client)).rejects.toThrow();
    await expect(writeAdminAuditLog({ action: "A", entityType: "P", details: { nested: { "user-agent": "x" } } }, client)).rejects.toThrow();
  });
});
