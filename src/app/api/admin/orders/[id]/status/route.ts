// This route validates and applies administrator order status transitions with atomic auditing.
import { fail, ok } from "@/lib/api-response";
import { OrderServiceError, updateAdminOrderStatus } from "@/server/orders";
import { authorizeAdminApi, rejectCrossOrigin } from "@/server/require-admin-api";
import {
  adminUpdateOrderStatusSchema,
  describeOrderZodError,
  orderIdSchema,
} from "@/server/validations/order";

// This shared handler serves both PUT and PATCH status transition requests for admins.
async function handleStatusUpdate(request: Request, context: { params: Promise<{ id: string }> }) {
  // This check blocks cross-origin state-changing admin order mutations.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  // This guard enforces active, 2FA-enabled administrator privileges on the backend.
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

// This handler exposes PUT /api/admin/orders/[id]/status per the API specification.
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleStatusUpdate(request, context);
}

// This handler also accepts PATCH /api/admin/orders/[id]/status using identical validation and auditing.
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleStatusUpdate(request, context);
}
