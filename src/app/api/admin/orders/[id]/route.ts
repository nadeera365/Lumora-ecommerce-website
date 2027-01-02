// This route provides admin single-order inspection and status updates under /api/admin/orders/[id].
import { fail, ok } from "@/lib/api-response";
import { getScopedOrderById, OrderServiceError, updateAdminOrderStatus } from "@/server/orders";
import { authorizeAdminApi, rejectCrossOrigin } from "@/server/require-admin-api";
import {
  adminUpdateOrderStatusSchema,
  describeOrderZodError,
  orderIdSchema,
} from "@/server/validations/order";

// This handler returns one order's full details to an active administrator.
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await authorizeAdminApi();
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const parsedId = orderIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("VALIDATION_ERROR", "Order identifier is invalid.", 400);
  }

  try {
    const order = await getScopedOrderById(parsedId.data, { id: auth.admin.id, role: "ADMIN" });
    if (!order) {
      return fail("NOT_FOUND", "Order was not found.", 404);
    }
    return ok(order, 200);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to load order details.", 500);
  }
}

// This shared handler delegates PUT and PATCH admin order status updates through the atomic service.
async function handleOrderMutation(request: Request, context: { params: Promise<{ id: string }> }) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  const auth = await authorizeAdminApi();
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const parsedId = orderIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("VALIDATION_ERROR", "Order identifier is invalid.", 400);
  }

  const parsedBody = adminUpdateOrderStatusSchema.safeParse(await request.json().catch(() => null));
  if (!parsedBody.success) {
    return fail("VALIDATION_ERROR", describeOrderZodError("Order status update is invalid", parsedBody.error), 400);
  }

  try {
    const updated = await updateAdminOrderStatus(parsedId.data, parsedBody.data, auth.admin.id);
    return ok(updated, 200);
  } catch (error) {
    if (error instanceof OrderServiceError) {
      return fail(error.code, error.message, error.status);
    }
    return fail("INTERNAL_ERROR", "Unable to update order status.", 500);
  }
}

// This handler supports PUT /api/admin/orders/[id] status updates.
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleOrderMutation(request, context);
}

// This handler supports PATCH /api/admin/orders/[id] status updates.
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleOrderMutation(request, context);
}
