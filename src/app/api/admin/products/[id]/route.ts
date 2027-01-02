// This route updates or soft-archives a product for authorized administrators.
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { fail, ok } from "@/lib/api-response";
import { writeAdminAuditLog } from "@/server/audit";
import { authorizeAdminApi, mapProductError, rejectCrossOrigin } from "@/server/require-admin-api";
import { describeZodError, updateProductSchema } from "@/server/validations/product";
import { z } from "zod";

// This schema validates product identifiers supplied in the route path.
const idSchema = z.string().cuid();

// This explicit select projects only admin-safe product and variant fields for snapshots and responses.
const ADMIN_PRODUCT_SELECT = {
  id: true,
  slug: true,
  name: true,
  description: true,
  category: true,
  gender: true,
  image: true,
  images: true,
  priceLkr: true,
  isFeatured: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  variants: {
    orderBy: { size: "asc" as const },
    select: {
      id: true,
      productId: true,
      size: true,
      sku: true,
      stock: true,
      priceLkr: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  },
} satisfies Prisma.ProductSelect;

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
  try {
    // This transaction loads the before snapshot, updates product/variants, and writes audit columns atomically.
    const product = await prisma.$transaction(async (transaction) => {
      // This query reads the before snapshot inside the transaction to prevent TOCTOU audit drift.
      const before = await transaction.product.findUnique({ where: { id }, select: ADMIN_PRODUCT_SELECT });
      if (!before) return null;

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
        select: { priceLkr: true },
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
      const result = await transaction.product.findUniqueOrThrow({ where: { id }, select: ADMIN_PRODUCT_SELECT });
      // This audit event stores sanitized before and after snapshots in their dedicated columns atomically.
      await writeAdminAuditLog(
        {
          adminId: authorization.admin.id,
          action: "PRODUCT_UPDATED",
          entityType: "Product",
          entityId: id,
          before: before as unknown as Record<string, unknown>,
          after: result as unknown as Record<string, unknown>,
        },
        transaction,
      );
      return result;
    });
    if (!product) return fail("NOT_FOUND", "Product was not found.", 404);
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
  try {
    // This transaction reads the before snapshot, disables the product and active variants, and audits atomically.
    const found = await prisma.$transaction(async (transaction) => {
      // This query reads the before snapshot inside the transaction to prevent TOCTOU audit drift.
      const before = await transaction.product.findUnique({ where: { id }, select: ADMIN_PRODUCT_SELECT });
      if (!before) return false;

      await transaction.product.update({ where: { id }, data: { isActive: false }, select: { id: true } });
      await transaction.productVariant.updateMany({ where: { productId: id, isActive: true }, data: { isActive: false } });
      const archived = await transaction.product.findUniqueOrThrow({ where: { id }, select: ADMIN_PRODUCT_SELECT });
      // This audit event records sanitized before and after archive snapshots without request metadata.
      await writeAdminAuditLog(
        {
          adminId: authorization.admin.id,
          action: "PRODUCT_ARCHIVED",
          entityType: "Product",
          entityId: id,
          before: before as unknown as Record<string, unknown>,
          after: archived as unknown as Record<string, unknown>,
        },
        transaction,
      );
      return true;
    });
    if (!found) return fail("NOT_FOUND", "Product was not found.", 404);
    return new Response(null, { status: 204 });
  } catch (error) {
    // This branch maps Prisma errors to safe responses without leaking details.
    return mapProductError(error, "Unable to archive product.");
  }
}
