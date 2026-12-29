// This route serves the public active clothing catalog with validated filtering and pagination.
import { prisma } from "@/lib/prisma";
import { fail, ok } from "@/lib/api-response";
import { catalogQuerySchema } from "@/server/validations/product";

// This handler returns catalog products and only active size variants.
export async function GET(request: Request) {
  // This block validates all public query parameters before database access.
  const query = catalogQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  if (!query.success) return fail("VALIDATION_ERROR", "Catalog filters are invalid.", 400);
  const { gender, category, size, search, sort, page, limit } = query.data;
  // This filter always excludes archived products and only matches in-stock requested sizes.
  const where = {
    isActive: true,
    ...(gender ? { gender } : {}),
    ...(category ? { category } : {}),
    ...(size ? { variants: { some: { size, stock: { gt: 0 }, isActive: true } } } : {}),
    ...(search ? { OR: [
      { name: { contains: search, mode: "insensitive" as const } },
      { description: { contains: search, mode: "insensitive" as const } },
    ] } : {}),
  };
  // This block applies stable catalog sorting and a bounded result window.
  const orderBy = sort === "price_asc" ? { priceLkr: "asc" as const }
    : sort === "price_desc" ? { priceLkr: "desc" as const }
      : { createdAt: "desc" as const };
  // This query returns matching products and total count in parallel.
  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      // This explicit select exposes only public catalog fields.
      select: {
        id: true, slug: true, name: true, description: true, category: true, gender: true, image: true, images: true, priceLkr: true, isFeatured: true,
        variants: { where: { isActive: true }, orderBy: { size: "asc" }, select: { id: true, size: true, stock: true, priceLkr: true } },
      },
    }),
    prisma.product.count({ where }),
  ]);
  return ok({ items, page, limit, pageSize: limit, total });
}
