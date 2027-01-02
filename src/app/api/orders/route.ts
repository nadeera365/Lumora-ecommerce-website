// This route creates transactional orders and lists the authenticated customer's orders.
import { fail, ok } from "@/lib/api-response";
import { buildPayHereCheckoutPayload, isPayHereConfigured } from "@/lib/payhere";
import { getCurrentUser } from "@/server/guards";
import { createAtomicOrder, listCustomerOrders, OrderServiceError } from "@/server/orders";
import { rejectCrossOrigin } from "@/server/origin";
import {
  createOrderSchema,
  describeOrderZodError,
  parseCustomerOrdersQuery,
} from "@/server/validations/order";

// This handler returns paginated orders belonging strictly to the authenticated customer.
export async function GET(request: Request) {
  try {
    // This guard requires an active verified session cookie before reading order history.
    const user = await getCurrentUser();
    if (!user) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const { page, pageSize } = parseCustomerOrdersQuery(new URL(request.url).searchParams);
    const result = await listCustomerOrders(user.id, page, pageSize);
    return ok(result, 200);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to load orders.", 500);
  }
}

// This handler verifies authentication, validates checkout payloads, decrements stock atomically, and creates one order.
export async function POST(request: Request) {
  // This check blocks cross-origin state-changing order creation requests.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  try {
    // This guard requires an active verified session cookie before validating payloads or touching stock.
    const user = await getCurrentUser();
    if (!user) {
      return fail("UNAUTHORIZED", "Sign in required to place an order.", 401);
    }

    // This block strictly validates checkout fields and rejects tampered pricing or status keys.
    const parsed = createOrderSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return fail("VALIDATION_ERROR", describeOrderZodError("Order payload is invalid", parsed.error), 400);
    }

    // This check fails closed before creating any dangling order or decrementing stock when PayHere is not configured.
    if (parsed.data.paymentMethod === "PAYHERE" && !isPayHereConfigured()) {
      return fail("SERVICE_UNAVAILABLE", "Online payment service is currently unavailable.", 503);
    }

    // This call derives userId strictly from the verified HttpOnly session cookie.
    const order = await createAtomicOrder(parsed.data, user.id);

    // This branch attaches the server-signed PayHere Hosted Checkout form payload without exposing merchant secrets.
    if (parsed.data.paymentMethod === "PAYHERE") {
      const payhere = buildPayHereCheckoutPayload(order);
      return ok({ ...order, payhere }, 201);
    }

    return ok(order, 201);
  } catch (error) {
    if (error instanceof OrderServiceError) {
      return fail(error.code, error.message, error.status);
    }
    return fail("INTERNAL_ERROR", "Unable to place order.", 500);
  }
}
