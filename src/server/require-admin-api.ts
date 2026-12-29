// This helper maps backend administrator guard failures to safe API responses.
import { Prisma } from "@prisma/client";
import { fail } from "@/lib/api-response";
import { ForbiddenError, requireAdmin, UnauthorizedError, type CurrentUser } from "@/server/guards";
export { rejectCrossOrigin } from "@/server/origin";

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

// This function maps Prisma and unexpected errors to safe, non-leaking API responses.
export function mapProductError(error: unknown, fallbackMessage: string): Response {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return fail("CONFLICT", "A product slug or variant SKU already exists.", 409);
    if (error.code === "P2003") return fail("CONFLICT", "Product data is referenced by other records.", 409);
    if (error.code === "P2025") return fail("NOT_FOUND", "Product was not found.", 404);
  }
  return fail("INTERNAL_ERROR", fallbackMessage, 500);
}
