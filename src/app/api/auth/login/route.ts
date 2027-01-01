// This route authenticates active customers with account-level lockout.
import { prisma } from "@/lib/prisma";
import { setAuthCookie, verifyPassword } from "@/lib/auth";
import { signLumoraJwt } from "@/lib/jwt";
import { fail, ok } from "@/lib/api-response";
import { rejectCrossOrigin } from "@/server/origin";
import { loginSchema } from "@/server/validations/auth";

// This handler verifies customer credentials and issues a session cookie.
export async function POST(request: Request) {
  // This check blocks cross-origin customer login submissions.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  // This block validates request shape and normalizes the email.
  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("VALIDATION_ERROR", "Valid email and password are required.", 400);

  // This query loads only the minimum credential and lockout fields required for customer login.
  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      passwordHash: true,
      failedLoginAttempts: true,
      lockedUntil: true,
    },
  });
  if (!user || user.role !== "CUSTOMER") return fail("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);

  // This block enforces lock expiry and active account status.
  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) return fail("ACCOUNT_LOCKED", "Account is temporarily locked.", 423);
  if (!user.isActive) return fail("ACCOUNT_INACTIVE", "This account is inactive.", 403);

  // This block resets expired lockouts, increments failed attempts, and locks after the fifth failure.
  if (!(await verifyPassword(parsed.data.password, user.passwordHash))) {
    const baseAttempts = user.lockedUntil && user.lockedUntil <= now ? 0 : user.failedLoginAttempts;
    const attempts = baseAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: attempts, lockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 60_000) : null },
    });
    return fail("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
  }

  // This block resets lockout state and creates the safe session identity.
  await prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
  const profile = { id: user.id, name: user.name, email: user.email, role: user.role };
  const token = await signLumoraJwt({ userId: user.id, role: "CUSTOMER", tokenType: "session" });
  await setAuthCookie("lumora_session", token, { userId: user.id, role: "CUSTOMER", tokenType: "session" });
  return ok(profile);
}
