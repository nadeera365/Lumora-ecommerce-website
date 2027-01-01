// This route confirms first-time TOTP enrollment and upgrades the challenge session.
import { prisma } from "@/lib/prisma";
import { clearTwoFactorCookie, readAuthCookie, setAuthCookie } from "@/lib/auth";
import { verifyLumoraJwt, signLumoraJwt, TWO_FACTOR_COOKIE_NAME } from "@/lib/jwt";
import { verifyTotpCode } from "@/lib/totp";
import { fail, ok } from "@/lib/api-response";
import { rejectCrossOrigin } from "@/server/origin";
import { confirm2faSchema } from "@/server/validations/auth";
import { writeAdminAuditLog } from "@/server/audit";

// This handler upgrades a valid pending admin challenge after TOTP verification.
export async function POST(request: Request) {
  // This check blocks cross-origin 2FA confirmation requests before parsing input.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  // This block validates the one-time code and challenge token.
  const parsed = confirm2faSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("VALIDATION_ERROR", "A six-digit authenticator code is required.", 400);
  const challenge = await readAuthCookie(TWO_FACTOR_COOKIE_NAME);
  if (!challenge) return fail("UNAUTHORIZED", "Authentication required.", 401);
  let claims;
  try { claims = await verifyLumoraJwt(challenge); } catch { return fail("UNAUTHORIZED", "Authentication required.", 401); }
  if (claims.role !== "ADMIN" || claims.tokenType !== "2fa_challenge") return fail("UNAUTHORIZED", "Authentication required.", 401);

  // This query revalidates active admin state and reads only the fields needed for 2FA confirmation.
  const user = await prisma.user.findUnique({
    where: { id: claims.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      totpSecret: true,
      failedLoginAttempts: true,
      lockedUntil: true,
    },
  });
  if (!user || !user.isActive || user.role !== "ADMIN" || !user.totpSecret) return fail("FORBIDDEN", "Administrator access is unavailable.", 403);

  // This block rejects locked administrator accounts before evaluating any TOTP code.
  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    await writeAdminAuditLog({ adminId: user.id, attemptedEmail: user.email, action: "ADMIN_LOGIN_LOCKED", entityType: "User" });
    return fail("ACCOUNT_LOCKED", "Account is temporarily locked.", 423);
  }

  // This block enforces brute-force lockout and privacy-safe auditing on invalid TOTP submissions.
  if (!verifyTotpCode(user.totpSecret, parsed.data.totpCode)) {
    const baseAttempts = user.lockedUntil && user.lockedUntil <= now ? 0 : user.failedLoginAttempts;
    const attempts = baseAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: attempts,
        lockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 60_000) : null,
      },
    });
    await writeAdminAuditLog({
      adminId: user.id,
      attemptedEmail: user.email,
      action: attempts >= 5 ? "ADMIN_LOGIN_LOCKED" : "ADMIN_2FA_FAILED",
      entityType: "User",
    });
    return fail("INVALID_TOTP", "The authenticator code is invalid.", 401);
  }

  // This block enables TOTP, resets lockout counters, issues the admin session, and records the security event.
  await prisma.user.update({ where: { id: user.id }, data: { totpEnabled: true, failedLoginAttempts: 0, lockedUntil: null } });
  await clearTwoFactorCookie();
  const token = await signLumoraJwt({ userId: user.id, role: "ADMIN", tokenType: "session" });
  await setAuthCookie("lumora_session", token, { userId: user.id, role: "ADMIN", tokenType: "session" });
  await writeAdminAuditLog({ adminId: user.id, attemptedEmail: user.email, action: "ADMIN_2FA_ENABLED", entityType: "User" });
  return ok({ id: user.id, name: user.name, email: user.email, role: user.role });
}
