// This helper maps backend administrator guard failures to safe API responses.
import { Prisma } from "@prisma/client";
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

// This function rejects state-changing requests whose Origin header does not match the app origin.
export function rejectCrossOrigin(request: Request): Response | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  // This block collects the configured app origin and the request's own origin as allowed values.
  const allowed = new Set<string>([new URL(request.url).origin]);
  try { if (process.env.NEXT_PUBLIC_APP_URL) allowed.add(new URL(process.env.NEXT_PUBLIC_APP_URL).origin); } catch { /* invalid configured URL is ignored */ }
  return allowed.has(origin) ? null : fail("FORBIDDEN", "Cross-origin requests are not allowed.", 403);
}

// This function maps Prisma and unexpected errors to safe, non-leaking API responses.
export function mapProductError(error: unknown, fallbackMessage: string): Response {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return fail("CONFLICT", "A product slug or variant SKU already exists.", 409);
    if (error.code === "P2003") return fail("CONFLICT", "Product data is referenced by other records.", 409);
    if (error.code === "P2025") return fail("NOT_FOUND", "Product was not found.", 404);
  }
  return fail("INTERNAL_ERROR", fallbackMessage, 500);
}
