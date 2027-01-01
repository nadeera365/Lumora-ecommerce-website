// This route records administrator logout and expires the authentication cookie.
import { clearAuthCookie, clearTwoFactorCookie, readAuthCookie } from "@/lib/auth";
import { SESSION_COOKIE_NAME, verifyLumoraJwt } from "@/lib/jwt";
import { prisma } from "@/lib/prisma";
import { writeAdminAuditLog } from "@/server/audit";
import { rejectCrossOrigin } from "@/server/origin";
import { fail } from "@/lib/api-response";

// This handler clears the session and logs out an authenticated admin when applicable.
export async function POST(request: Request) {
  // This check blocks cross-origin logout submissions.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  // This block reads only the auth cookie and never inspects request metadata.
  const token = await readAuthCookie();
  if (!token) return fail("UNAUTHORIZED", "Authentication required.", 401);
  try {
    const claims = await verifyLumoraJwt(token);
    if (claims.tokenType !== "session") return fail("UNAUTHORIZED", "Authentication required.", 401);
    if (claims.role === "ADMIN") {
      const admin = await prisma.user.findUnique({ where: { id: claims.userId }, select: { email: true, role: true, isActive: true } });
      if (admin?.role === "ADMIN") await writeAdminAuditLog({ adminId: claims.userId, attemptedEmail: admin.email, action: "ADMIN_LOGOUT", entityType: "User" });
    }
    await clearAuthCookie(SESSION_COOKIE_NAME);
    await clearTwoFactorCookie();
    return new Response(null, { status: 204 });
  } catch {
    await clearAuthCookie(SESSION_COOKIE_NAME);
    await clearTwoFactorCookie();
    return fail("UNAUTHORIZED", "Authentication required.", 401);
  }
}
