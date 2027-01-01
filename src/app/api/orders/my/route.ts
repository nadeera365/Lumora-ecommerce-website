// This route returns paginated orders belonging exclusively to the authenticated customer.
import { fail, ok } from "@/lib/api-response";
import { getCurrentUser } from "@/server/guards";
import { listCustomerOrders } from "@/server/orders";
import { parseCustomerOrdersQuery } from "@/server/validations/order";

// This handler serves the documented GET /api/orders/my customer order history endpoint.
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const { page, pageSize } = parseCustomerOrdersQuery(new URL(request.url).searchParams);
    const result = await listCustomerOrders(user.id, page, pageSize);
    return ok(result, 200);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to load your orders.", 500);
  }
}
