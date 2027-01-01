// This route exposes privacy-safe public order tracking by public order number.
import { fail, ok } from "@/lib/api-response";
import { getPublicOrderTracking } from "@/server/orders";
import { orderNoSchema } from "@/server/validations/order";

// This handler returns only non-PII fulfillment status fields for the requested order number.
export async function GET(_request: Request, context: { params: Promise<{ orderNo: string }> }) {
  const { orderNo } = await context.params;
  const parsed = orderNoSchema.safeParse(orderNo);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Order number is invalid.", 400);
  }

  try {
    const tracking = await getPublicOrderTracking(parsed.data);
    if (!tracking) {
      return fail("NOT_FOUND", "Order was not found.", 404);
    }
    return ok(tracking, 200);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to track order.", 500);
  }
}
