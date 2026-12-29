// This route lists all admin products and creates products with nested size variants.
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { fail, ok } from "@/lib/api-response";
import { writeAdminAuditLog } from "@/server/audit";
import { authorizeAdminApi } from "@/server/require-admin-api";
import { createProductSchema } from "@/server/validations/product";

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
  const parsed = createProductSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("VALIDATION_ERROR", "Product details are invalid.", 400);
  const payload = parsed.data;
  try {
    // This transaction persists product metadata and all size variants atomically.
    const product = await prisma.$transaction((transaction) => transaction.product.create({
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
    }));
    // This audit event records the created product without secrets or request metadata.
    await writeAdminAuditLog({ adminId: authorization.admin.id, action: "PRODUCT_CREATED", entityType: "Product", entityId: product.id, details: product as unknown as Record<string, unknown> });
    return ok(product, 201);
  } catch (error) {
    // This branch maps unique slug or SKU collisions to a safe conflict response.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return fail("CONFLICT", "A product slug or variant SKU already exists.", 409);
    return fail("INTERNAL_ERROR", "Unable to create product.", 500);
  }
}
