// This route removes one size variant from an authenticated customer's cart.
import { fail } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/server/guards";
import { rejectCrossOrigin } from "@/server/origin";
import { variantIdSchema } from "@/server/validations/cart";

// This handler deletes the specified variant from the signed-in user's persisted cart.
export async function DELETE(request: Request, context: { params: Promise<{ variantId: string }> }) {
  // This check blocks cross-origin cart item deletions.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  // This block validates the dynamic variantId route segment before querying PostgreSQL.
  const { variantId } = await context.params;
  if (!variantIdSchema.safeParse(variantId).success) {
    return fail("VALIDATION_ERROR", "Variant identifier is invalid.", 400);
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      // This branch acknowledges guest removals handled in client browser state.
      return new Response(null, { status: 204 });
    }

    // This query deletes only the authenticated user's own cart row for the given variant.
    const deleted = await prisma.cartItem.deleteMany({
      where: { userId: user.id, variantId },
    });
    if (deleted.count === 0) {
      return fail("NOT_FOUND", "Cart item was not found.", 404);
    }

    return new Response(null, { status: 204 });
  } catch {
    // This branch prevents database details from leaking on unexpected failures.
    return fail("INTERNAL_ERROR", "Unable to remove cart item.", 500);
  }
}
