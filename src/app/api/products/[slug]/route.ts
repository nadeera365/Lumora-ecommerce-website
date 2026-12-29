// This route returns one active clothing product and its active size variants.
import { prisma } from "@/lib/prisma";
import { fail, ok } from "@/lib/api-response";
import { z } from "zod";

// This schema validates the public product slug path segment.
const slugSchema = z.string().min(1).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

// This handler finds a public product by its validated slug.
export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  // This block validates the dynamic route segment before querying PostgreSQL.
  const { slug } = await context.params;
  if (!slugSchema.safeParse(slug).success) return fail("VALIDATION_ERROR", "Product slug is invalid.", 400);
  // This query excludes archived records and limits the variant response to public inventory fields.
  const product = await prisma.product.findFirst({
    where: { slug, isActive: true },
    select: {
      id: true, slug: true, name: true, description: true, category: true, gender: true, image: true, images: true, priceLkr: true, isFeatured: true,
      variants: {
        where: { isActive: true },
        orderBy: { size: "asc" },
        select: { id: true, size: true, sku: true, stock: true, priceLkr: true },
      },
    },
  });
  if (!product) return fail("NOT_FOUND", "Product was not found.", 404);
  return ok(product);
}
