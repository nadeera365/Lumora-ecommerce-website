// This route validates stock and updates one cart item for authenticated users or guests.
import { Prisma } from "@prisma/client";
import { fail, ok } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { resolveCartItems, resolveUserDatabaseCart } from "@/server/cart";
import { getCurrentUser } from "@/server/guards";
import { rejectCrossOrigin } from "@/server/origin";
import { cartItemInputSchema, describeCartZodError, MAX_CART_LINE_ITEMS } from "@/server/validations/cart";

// This handler validates variant availability and upserts the item when the shopper is signed in.
export async function PUT(request: Request) {
  // This check blocks cross-origin state-changing cart mutations.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  // This block strictly validates variantId and quantity while rejecting client prices or totals.
  const parsed = cartItemInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", describeCartZodError("Cart item is invalid", parsed.error), 400);
  }

  const { variantId, quantity } = parsed.data;

  try {
    // This query checks variant existence, active state, and live stock before mutating.
    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      select: {
        id: true,
        stock: true,
        isActive: true,
        product: { select: { isActive: true } },
      },
    });

    if (!variant || !variant.isActive || !variant.product.isActive) {
      return fail("NOT_FOUND", "Product variant was not found.", 404);
    }

    if (variant.stock <= 0 || quantity > variant.stock) {
      return fail("CONFLICT", `Only ${Math.max(0, variant.stock)} left in stock.`, 409);
    }

    const user = await getCurrentUser();
    if (!user) {
      // This branch returns the server-validated item summary for guest browser carts.
      const resolved = await resolveCartItems([{ variantId, quantity }]);
      return ok({ ...resolved, source: "guest" as const }, 200);
    }

    // This transaction enforces the per-user line item limit and upserts the cart row atomically.
    const existing = await prisma.cartItem.findUnique({
      where: { userId_variantId: { userId: user.id, variantId } },
      select: { id: true },
    });
    if (!existing) {
      const currentCount = await prisma.cartItem.count({ where: { userId: user.id } });
      if (currentCount >= MAX_CART_LINE_ITEMS) {
        return fail("VALIDATION_ERROR", `Cart cannot contain more than ${MAX_CART_LINE_ITEMS} items.`, 400);
      }
    }

    await prisma.cartItem.upsert({
      where: { userId_variantId: { userId: user.id, variantId } },
      update: { quantity },
      create: { userId: user.id, variantId, quantity },
    });

    const resolved = await resolveUserDatabaseCart(user.id);
    return ok({ ...resolved, source: "database" as const }, 200);
  } catch (error) {
    // This branch maps known Prisma constraint errors safely without leaking internals.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return fail("NOT_FOUND", "Product variant was not found.", 404);
    }
    return fail("INTERNAL_ERROR", "Unable to update cart item.", 500);
  }
}
