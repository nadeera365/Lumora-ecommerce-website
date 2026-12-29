// This route lists all admin products and creates products with nested size variants.
import { prisma } from "@/lib/prisma";
import { fail, ok } from "@/lib/api-response";
import { writeAdminAuditLog } from "@/server/audit";
import { authorizeAdminApi, mapProductError, rejectCrossOrigin } from "@/server/require-admin-api";
import { createProductSchema, describeZodError } from "@/server/validations/product";

// This handler returns active and inactive products only to an authorized administrator.
export async function GET() {
  // This block enforces backend administrator authorization before catalog access.
  const authorization = await authorizeAdminApi();
  if ("response" in authorization) return authorization.response;
  // This query includes all product states and each related size variant.
  const products = await prisma.product.findMany({ include: { variants: { orderBy: { size: "asc" } } }, orderBy: { createdAt: "desc" } });
  return ok(products);
}

// This handler validates and transactionally creates an admin product and its variants.
export async function POST(request: Request) {
  // This block rejects unauthorized callers before parsing or mutating product data.
  const authorization = await authorizeAdminApi();
  if ("response" in authorization) return authorization.response;
  // This check blocks cross-origin state-changing requests.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  const parsed = createProductSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("VALIDATION_ERROR", describeZodError("Product details are invalid", parsed.error), 400);
  const payload = parsed.data;
  try {
    // This transaction persists product metadata, size variants, and the audit record atomically.
    const product = await prisma.$transaction(async (transaction) => {
      const created = await transaction.product.create({
      data: {
        name: payload.name,
        slug: payload.slug,
        description: payload.description,
        priceLkr: payload.priceLkr,
        category: payload.category,
        gender: payload.gender,
        images: payload.images,
        image: payload.images[0],
        isFeatured: payload.isFeatured,
        isActive: payload.isActive,
        variants: { create: payload.variants.map((variant) => ({ ...variant, priceLkr: payload.priceLkr })) },
      },
      include: { variants: { orderBy: { size: "asc" } } },
      });
      // This audit event records the created product without secrets or request metadata.
      await writeAdminAuditLog({ adminId: authorization.admin.id, action: "PRODUCT_CREATED", entityType: "Product", entityId: created.id, details: created as unknown as Record<string, unknown> }, transaction);
      return created;
    });
    return ok(product, 201);
  } catch (error) {
    // This branch maps Prisma conflicts and unexpected failures to safe responses.
    return mapProductError(error, "Unable to create product.");
  }
}
