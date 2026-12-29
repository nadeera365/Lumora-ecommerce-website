// This helper maps backend administrator guard failures to safe API responses.
import { fail } from "@/lib/api-response";
import { ForbiddenError, requireAdmin, UnauthorizedError, type CurrentUser } from "@/server/guards";

// This function returns an active 2FA-enabled administrator or a standard denial response.
export async function authorizeAdminApi(): Promise<{ admin: CurrentUser } | { response: Response }> {
  try {
    return { admin: await requireAdmin() };
  } catch (error) {
    // This branch preserves the specified 401 versus 403 API behavior.
    if (error instanceof UnauthorizedError) return { response: fail("UNAUTHORIZED", "Authentication required.", 401) };
    if (error instanceof ForbiddenError) return { response: fail("FORBIDDEN", "Administrator access is required.", 403) };
    throw error;
  }
}
