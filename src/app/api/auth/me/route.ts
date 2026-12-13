// This route returns the authenticated account's safe public profile.
import { getCurrentUser } from "@/server/guards";
import { fail, ok } from "@/lib/api-response";

// This handler returns only safe profile fields for an active authenticated user.
export async function GET() {
  // This block resolves the session against the current database account.
  const user = await getCurrentUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  // This response exposes only the safe identity and optional customer contact profile.
  return ok({ id: user.id, name: user.name, email: user.email, phone: user.phone, address: user.address, city: user.city, role: user.role, isActive: user.isActive });
}
