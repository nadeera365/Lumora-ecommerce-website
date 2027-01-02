// This route validates client-submitted cart items strictly against PostgreSQL stock and pricing.
import { fail, ok } from "@/lib/api-response";
import { resolveCartItems } from "@/server/cart";
import { rejectCrossOrigin } from "@/server/origin";
import { cartValidateSchema, describeCartZodError } from "@/server/validations/cart";

// This handler recomputes whole-LKR cart totals and flags missing, inactive, or low-stock items.
export async function POST(request: Request) {
  // This check blocks cross-origin requests to the cart validation endpoint.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  // This block parses and strictly validates the submitted variant IDs and quantities.
  const parsed = cartValidateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", describeCartZodError("Cart payload is invalid", parsed.error), 400);
  }

  try {
    // This call queries PostgreSQL for authoritative prices, active status, and stock counts.
    const resolved = await resolveCartItems(parsed.data.items);
    return ok(resolved, 200);
  } catch {
    // This branch returns a safe generic error without exposing database details.
    return fail("INTERNAL_ERROR", "Unable to validate cart.", 500);
  }
}
