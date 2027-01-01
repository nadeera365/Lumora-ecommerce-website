// This route lists paginated customer orders for active 2FA-enabled administrators.
import { fail, ok } from "@/lib/api-response";
import { listAdminOrders } from "@/server/orders";
import { authorizeAdminApi } from "@/server/require-admin-api";
import { parseAdminOrdersQuery } from "@/server/validations/order";

// This handler enforces backend admin RBAC and bounded pagination on order reads.
export async function GET(request: Request) {
  const auth = await authorizeAdminApi();
  if ("response" in auth) return auth.response;

  try {
    const filters = parseAdminOrdersQuery(new URL(request.url).searchParams);
    const result = await listAdminOrders(filters);
    return ok(result, 200);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to load admin orders.", 500);
  }
}
