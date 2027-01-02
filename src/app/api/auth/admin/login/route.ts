// This route authenticates administrators, enrolls TOTP, and records privacy-safe outcomes.
import { prisma } from "@/lib/prisma";
import { setAuthCookie, verifyPassword } from "@/lib/auth";
import { signLumoraJwt } from "@/lib/jwt";
import { createTotpEnrollment, decryptTotpSecret, generateTotpEnrollment, verifyTotpCode } from "@/lib/totp";
import { fail, ok } from "@/lib/api-response";
import { rejectCrossOrigin } from "@/server/origin";
import { adminLoginSchema } from "@/server/validations/auth";
import { writeAdminAuditLog } from "@/server/audit";

// This handler enforces account lockout and the administrator's TOTP challenge.
export async function POST(request: Request) {
  // This check blocks cross-origin administrator login submissions.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  // This block validates input before querying credentials.
  const parsed = adminLoginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("VALIDATION_ERROR", "Valid admin credentials are required.", 400);
  const { email, password, totpCode } = parsed.data;

  // This query retrieves only the account fields needed for administrator authentication.
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      passwordHash: true,
      totpEnabled: true,
      totpSecret: true,
      failedLoginAttempts: true,
      lockedUntil: true,
    },
  });
  if (!user || user.role !== "ADMIN") {
    await writeAdminAuditLog({ attemptedEmail: email, action: "ADMIN_LOGIN_FAILED", entityType: "User" });
    return fail("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
  }

  // This block records attempts against a currently locked admin account and resets expired lockouts.
  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    await writeAdminAuditLog({ adminId: user.id, attemptedEmail: email, action: "ADMIN_LOGIN_LOCKED", entityType: "User" });
    return fail("ACCOUNT_LOCKED", "Account is temporarily locked.", 423);
  }
  const baseAttempts = user.lockedUntil && user.lockedUntil <= now ? 0 : user.failedLoginAttempts;

  // This block rejects inactive accounts and records failed credentials without request metadata.
  if (!user.isActive || !(await verifyPassword(password, user.passwordHash))) {
    const attempts = baseAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: attempts, lockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 60_000) : null },
    });
    await writeAdminAuditLog({ adminId: user.id, attemptedEmail: email, action: attempts >= 5 ? "ADMIN_LOGIN_LOCKED" : "ADMIN_LOGIN_FAILED", entityType: "User" });
    return fail("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
  }

  // This block creates the first encrypted TOTP secret without enabling login yet.
  if (!user.totpEnabled) {
    let encrypted = user.totpSecret;
    let qrDataUrl: string | undefined;
    let manualKey: string | undefined;
    if (!encrypted) {
      const enrollment = await generateTotpEnrollment(user.email);
      encrypted = enrollment.encryptedSecret;
      qrDataUrl = enrollment.qrDataUrl;
      manualKey = enrollment.secret;
      await prisma.user.update({ where: { id: user.id }, data: { totpSecret: encrypted } });
    } else {
      const enrollment = await createTotpEnrollment(decryptTotpSecret(encrypted), user.email);
      qrDataUrl = enrollment.qrDataUrl;
      manualKey = enrollment.secret;
    }
    const token = await signLumoraJwt({ userId: user.id, role: "ADMIN", tokenType: "2fa_challenge" });
    await setAuthCookie("lumora_2fa", token, { userId: user.id, role: "ADMIN", tokenType: "2fa_challenge" });
    await writeAdminAuditLog({ adminId: user.id, attemptedEmail: email, action: "ADMIN_2FA_CHALLENGE", entityType: "User" });
    return ok({ requires2faSetup: true, qrDataUrl, manualKey });
  }

  // This block requests a second factor when an enabled admin omits the code.
  if (!totpCode) {
    const token = await signLumoraJwt({ userId: user.id, role: "ADMIN", tokenType: "2fa_challenge" });
    await setAuthCookie("lumora_2fa", token, { userId: user.id, role: "ADMIN", tokenType: "2fa_challenge" });
    await writeAdminAuditLog({ adminId: user.id, attemptedEmail: email, action: "ADMIN_2FA_CHALLENGE", entityType: "User" });
    return ok({ requires2fa: true });
  }

  // This block rejects an invalid TOTP and clears attempts only after success.
  if (!user.totpSecret || !verifyTotpCode(user.totpSecret, totpCode)) {
    const attempts = baseAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: attempts, lockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 60_000) : null },
    });
    await writeAdminAuditLog({ adminId: user.id, attemptedEmail: email, action: attempts >= 5 ? "ADMIN_LOGIN_LOCKED" : "ADMIN_LOGIN_FAILED", entityType: "User" });
    return fail("INVALID_TOTP", "The authenticator code is invalid.", 401);
  }
  await prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
  const token = await signLumoraJwt({ userId: user.id, role: "ADMIN", tokenType: "session" });
  await setAuthCookie("lumora_session", token, { userId: user.id, role: "ADMIN", tokenType: "session" });
  await writeAdminAuditLog({ adminId: user.id, attemptedEmail: email, action: "ADMIN_LOGIN_SUCCESS", entityType: "User" });
  return ok({ id: user.id, name: user.name, email: user.email, role: user.role });
}
