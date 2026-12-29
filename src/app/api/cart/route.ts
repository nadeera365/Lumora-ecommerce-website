// This route returns the resolved cart for an authenticated customer or an empty guest state.
import { fail, ok } from "@/lib/api-response";
import { emptyResolvedCart, resolveUserDatabaseCart } from "@/server/cart";
import { getCurrentUser } from "@/server/guards";

// This handler resolves persisted database cart items for authenticated active users.
export async function GET() {
  try {
    // This check reads the verified HttpOnly session cookie without trusting client headers.
    const user = await getCurrentUser();
    if (!user) {
      return ok({ ...emptyResolvedCart(), source: "guest" as const }, 200);
    }

    // This query resolves the authenticated user's CartItem rows against current stock and prices.
    const resolved = await resolveUserDatabaseCart(user.id);
    return ok({ ...resolved, source: "database" as const }, 200);
  } catch {
    // This branch avoids leaking database errors to the browser.
    return fail("INTERNAL_ERROR", "Unable to load cart.", 500);
  }
}
