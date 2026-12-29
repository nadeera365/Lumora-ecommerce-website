// This route updates or soft-archives a product for authorized administrators.
import { prisma } from "@/lib/prisma";
import { fail, ok } from "@/lib/api-response";
import { writeAdminAuditLog } from "@/server/audit";
import { authorizeAdminApi, mapProductError, rejectCrossOrigin } from "@/server/require-admin-api";
import { describeZodError, updateProductSchema } from "@/server/validations/product";
import { z } from "zod";

// This schema validates product identifiers supplied in the route path.
const idSchema = z.string().cuid();

// This handler updates product fields and synchronizes variants in one transaction.
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  // This block requires an active admin and validates the product identifier.
  const authorization = await authorizeAdminApi();
  if ("response" in authorization) return authorization.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return fail("VALIDATION_ERROR", "Product identifier is invalid.", 400);
  // This check blocks cross-origin state-changing requests.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  const parsed = updateProductSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("VALIDATION_ERROR", describeZodError("Product updates are invalid", parsed.error), 400);
  const payload = parsed.data;
  // This query loads the before snapshot used for existence checks and audit history.
  const before = await prisma.product.findUnique({ where: { id }, include: { variants: { orderBy: { size: "asc" } } } });
  if (!before) return fail("NOT_FOUND", "Product was not found.", 404);
  try {
    // This transaction updates product fields and upserts/deactivates supplied variants atomically.
    const product = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.product.update({
        where: { id },
        data: {
          name: payload.name,
          slug: payload.slug,
          description: payload.description,
          priceLkr: payload.priceLkr,
          category: payload.category,
          gender: payload.gender,
          images: payload.images,
          image: payload.images?.[0],
          isFeatured: payload.isFeatured,
          isActive: payload.isActive,
        },
      });
      // This block synchronizes explicitly submitted variants while preserving unsubmitted history.
      if (payload.variants) {
        for (const variant of payload.variants) {
          await transaction.productVariant.upsert({
            where: { productId_size: { productId: id, size: variant.size } },
            update: { sku: variant.sku, stock: variant.stock, priceLkr: updated.priceLkr, isActive: true },
            create: { productId: id, ...variant, priceLkr: updated.priceLkr },
          });
        }
        await transaction.productVariant.updateMany({
          where: { productId: id, size: { notIn: payload.variants.map((variant) => variant.size) } },
          data: { isActive: false },
        });
      } else if (payload.priceLkr !== undefined) {
        // This block keeps every active size variant aligned to a changed product price.
        await transaction.productVariant.updateMany({ where: { productId: id, isActive: true }, data: { priceLkr: updated.priceLkr } });
      }
      const result = await transaction.product.findUniqueOrThrow({ where: { id }, include: { variants: { orderBy: { size: "asc" } } } });
      // This audit event includes safe before and after snapshots inside the same transaction.
      await writeAdminAuditLog({ adminId: authorization.admin.id, action: "PRODUCT_UPDATED", entityType: "Product", entityId: id, details: { before, after: result } as unknown as Record<string, unknown> }, transaction);
      return result;
    });
    return ok(product);
  } catch (error) {
    // This branch maps conflicts, missing rows, and unexpected failures to safe responses.
    return mapProductError(error, "Unable to update product.");
  }
}

// This handler archives a product instead of deleting order-linked catalog data.
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  // This block enforces administrator access and validates the target identifier.
  const authorization = await authorizeAdminApi();
  if ("response" in authorization) return authorization.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return fail("VALIDATION_ERROR", "Product identifier is invalid.", 400);
  // This check blocks cross-origin state-changing requests.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  // This query retrieves the snapshot required for a safe archive audit event.
  const before = await prisma.product.findUnique({ where: { id }, include: { variants: { orderBy: { size: "asc" } } } });
  if (!before) return fail("NOT_FOUND", "Product was not found.", 404);
  try {
    // This transaction disables the product and every active variant, then audits atomically.
    await prisma.$transaction(async (transaction) => {
      const archived = await transaction.product.update({ where: { id }, data: { isActive: false } });
      await transaction.productVariant.updateMany({ where: { productId: id, isActive: true }, data: { isActive: false } });
      // This audit event records the archive state transition without request metadata.
      await writeAdminAuditLog({ adminId: authorization.admin.id, action: "PRODUCT_ARCHIVED", entityType: "Product", entityId: id, details: { before, after: archived } as unknown as Record<string, unknown> }, transaction);
    });
    return new Response(null, { status: 204 });
  } catch (error) {
    // This branch maps Prisma errors to safe responses without leaking details.
    return mapProductError(error, "Unable to archive product.");
  }
}
