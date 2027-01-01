// This route returns one order strictly scoped to its authenticated owner or an active admin.
import { fail, ok } from "@/lib/api-response";
import { getCurrentUser } from "@/server/guards";
import { getScopedOrderById } from "@/server/orders";
import { orderIdSchema } from "@/server/validations/order";

// This handler enforces authentication and IDOR-safe ownership scoping on order reads.
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const { id } = await context.params;
    const parsedId = orderIdSchema.safeParse(id);
    if (!parsedId.success) {
      return fail("VALIDATION_ERROR", "Order identifier is invalid.", 400);
    }

    // This query returns null (404) when a customer requests another user's order ID.
    const order = await getScopedOrderById(parsedId.data, { id: user.id, role: user.role });
    if (!order) {
      return fail("NOT_FOUND", "Order was not found.", 404);
    }

    return ok(order, 200);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to load order details.", 500);
  }
}
