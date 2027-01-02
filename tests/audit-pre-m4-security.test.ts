// This suite verifies Pre-Module 4 Batch A security hardening across auth routes, lockout resets, and audit snapshots.
import { beforeEach, describe, expect, it, vi } from "vitest";

// This mock set isolates Prisma, session cookies, TOTP helpers, and admin guards deterministically.
const mocks = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  userCreate: vi.fn(),
  userUpdate: vi.fn(),
  productFindUnique: vi.fn(),
  productFindUniqueOrThrow: vi.fn(),
  productUpdate: vi.fn(),
  variantUpsert: vi.fn(),
  variantUpdateMany: vi.fn(),
  auditCreate: vi.fn(),
  transaction: vi.fn(),
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
  setAuthCookie: vi.fn(),
  readAuthCookie: vi.fn(),
  clearAuthCookie: vi.fn(),
  clearTwoFactorCookie: vi.fn(),
  signLumoraJwt: vi.fn(),
  verifyLumoraJwt: vi.fn(),
  generateTotpEnrollment: vi.fn(),
  createTotpEnrollment: vi.fn(),
  decryptTotpSecret: vi.fn(),
  verifyTotpCode: vi.fn(),
  requireAdmin: vi.fn(),
}));

// This mock wires Prisma models and interactive transactions to the hoisted spies.
vi.mock("@/lib/prisma", () => {
  const tx = {
    product: {
      findUnique: mocks.productFindUnique,
      findUniqueOrThrow: mocks.productFindUniqueOrThrow,
      update: mocks.productUpdate,
    },
    productVariant: {
      upsert: mocks.variantUpsert,
      updateMany: mocks.variantUpdateMany,
    },
    adminAuditLog: {
      create: mocks.auditCreate,
    },
  };
  return {
    prisma: {
      user: {
        findUnique: mocks.userFindUnique,
        create: mocks.userCreate,
        update: mocks.userUpdate,
      },
      product: {
        findUnique: mocks.productFindUnique,
      },
      adminAuditLog: {
        create: mocks.auditCreate,
      },
      $transaction: mocks.transaction.mockImplementation(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    },
  };
});

// These mocks isolate auth cookies, JWT signing, TOTP checks, and admin authorization guards.
vi.mock("@/lib/auth", () => ({
  hashPassword: mocks.hashPassword,
  verifyPassword: mocks.verifyPassword,
  setAuthCookie: mocks.setAuthCookie,
  readAuthCookie: mocks.readAuthCookie,
  clearAuthCookie: mocks.clearAuthCookie,
  clearTwoFactorCookie: mocks.clearTwoFactorCookie,
}));
vi.mock("@/lib/jwt", () => ({
  signLumoraJwt: mocks.signLumoraJwt,
  verifyLumoraJwt: mocks.verifyLumoraJwt,
  SESSION_COOKIE_NAME: "lumora_session",
  TWO_FACTOR_COOKIE_NAME: "lumora_2fa",
}));
vi.mock("@/lib/totp", () => ({
  generateTotpEnrollment: mocks.generateTotpEnrollment,
  createTotpEnrollment: mocks.createTotpEnrollment,
  decryptTotpSecret: mocks.decryptTotpSecret,
  verifyTotpCode: mocks.verifyTotpCode,
}));
vi.mock("@/server/guards", () => ({
  requireAdmin: mocks.requireAdmin,
  UnauthorizedError: class UnauthorizedError extends Error {},
  ForbiddenError: class ForbiddenError extends Error {},
}));

// This helper creates a JSON POST/PUT/DELETE Request with an optional Origin header.
function makeRequest(url: string, method: string, body?: unknown, origin?: string): Request {
  return new Request(url, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(origin ? { origin } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

// This setup resets all spies to clean defaults before each security test case.
beforeEach(() => {
  vi.clearAllMocks();
  mocks.hashPassword.mockResolvedValue("argon2-hash");
  mocks.verifyPassword.mockResolvedValue(true);
  mocks.setAuthCookie.mockResolvedValue(undefined);
  mocks.readAuthCookie.mockResolvedValue("challenge-token");
  mocks.clearAuthCookie.mockResolvedValue(undefined);
  mocks.clearTwoFactorCookie.mockResolvedValue(undefined);
  mocks.signLumoraJwt.mockResolvedValue("signed-jwt");
  mocks.verifyLumoraJwt.mockResolvedValue({ userId: "admin-1", role: "ADMIN", tokenType: "2fa_challenge" });
  mocks.decryptTotpSecret.mockReturnValue("DECRYPTED-SECRET");
  mocks.createTotpEnrollment.mockResolvedValue({ secret: "DECRYPTED-SECRET", otpauthUri: "otpauth://test", qrDataUrl: "data:image/png;base64,qr" });
  mocks.verifyTotpCode.mockReturnValue(true);
  mocks.userUpdate.mockResolvedValue({});
  mocks.auditCreate.mockResolvedValue({ id: "audit-1" });
  mocks.requireAdmin.mockResolvedValue({ id: "admin-1", role: "ADMIN", isActive: true, totpEnabled: true });
});

describe("Pre-Module 4 Batch A security hardening", () => {
  // This case verifies cross-origin Origin headers receive 403 on all five /api/auth/* POST routes.
  it("rejects cross-origin POST requests across all five /api/auth/* routes with 403", async () => {
    const { POST: loginPost } = await import("@/app/api/auth/login/route");
    const { POST: registerPost } = await import("@/app/api/auth/register/route");
    const { POST: logoutPost } = await import("@/app/api/auth/logout/route");
    const { POST: adminLoginPost } = await import("@/app/api/auth/admin/login/route");
    const { POST: confirm2faPost } = await import("@/app/api/auth/admin/2fa/confirm/route");

    const evilOrigin = "https://attacker.example";
    expect((await loginPost(makeRequest("http://localhost/api/auth/login", "POST", { email: "c@example.com", password: "Password1!" }, evilOrigin))).status).toBe(403);
    expect((await registerPost(makeRequest("http://localhost/api/auth/register", "POST", { name: "Jane", email: "j@example.com", password: "Password1!" }, evilOrigin))).status).toBe(403);
    expect((await logoutPost(makeRequest("http://localhost/api/auth/logout", "POST", undefined, evilOrigin))).status).toBe(403);
    expect((await adminLoginPost(makeRequest("http://localhost/api/auth/admin/login", "POST", { email: "a@example.com", password: "Password1!" }, evilOrigin))).status).toBe(403);
    expect((await confirm2faPost(makeRequest("http://localhost/api/auth/admin/2fa/confirm", "POST", { totpCode: "123456" }, evilOrigin))).status).toBe(403);
    expect(mocks.userFindUnique).not.toHaveBeenCalled();
  });

  // This case verifies 2fa/confirm blocks locked admins with 423, tracks failures, locks at 5, and writes audit events.
  it("hardens /api/auth/admin/2fa/confirm with lockout enforcement and privacy-safe failure auditing", async () => {
    const { POST } = await import("@/app/api/auth/admin/2fa/confirm/route");
    const futureLock = new Date(Date.now() + 10 * 60_000);

    // Locked account returns 423 without evaluating the TOTP code.
    mocks.userFindUnique.mockResolvedValueOnce({
      id: "admin-1",
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
      isActive: true,
      totpSecret: "enc-secret",
      failedLoginAttempts: 5,
      lockedUntil: futureLock,
    });
    const lockedRes = await POST(makeRequest("http://localhost/api/auth/admin/2fa/confirm", "POST", { totpCode: "123456" }));
    expect(lockedRes.status).toBe(423);
    expect(mocks.verifyTotpCode).not.toHaveBeenCalled();
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ adminId: "admin-1", action: "ADMIN_LOGIN_LOCKED", resourceType: "User" }),
    }));

    // Invalid code below threshold increments attempts and audits ADMIN_2FA_FAILED.
    mocks.userFindUnique.mockResolvedValueOnce({
      id: "admin-1",
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
      isActive: true,
      totpSecret: "enc-secret",
      failedLoginAttempts: 2,
      lockedUntil: null,
    });
    mocks.verifyTotpCode.mockReturnValueOnce(false);
    const failedRes = await POST(makeRequest("http://localhost/api/auth/admin/2fa/confirm", "POST", { totpCode: "000000" }));
    expect(failedRes.status).toBe(401);
    expect(mocks.userUpdate).toHaveBeenCalledWith({
      where: { id: "admin-1" },
      data: { failedLoginAttempts: 3, lockedUntil: null },
    });
    expect(mocks.auditCreate).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ adminId: "admin-1", action: "ADMIN_2FA_FAILED", resourceType: "User" }),
    }));

    // Fifth failed attempt locks the account for 15 minutes and audits ADMIN_LOGIN_LOCKED.
    mocks.userFindUnique.mockResolvedValueOnce({
      id: "admin-1",
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
      isActive: true,
      totpSecret: "enc-secret",
      failedLoginAttempts: 4,
      lockedUntil: null,
    });
    mocks.verifyTotpCode.mockReturnValueOnce(false);
    const fifthRes = await POST(makeRequest("http://localhost/api/auth/admin/2fa/confirm", "POST", { totpCode: "000000" }));
    expect(fifthRes.status).toBe(401);
    expect(mocks.userUpdate).toHaveBeenLastCalledWith({
      where: { id: "admin-1" },
      data: { failedLoginAttempts: 5, lockedUntil: expect.any(Date) },
    });
    expect(mocks.auditCreate).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ adminId: "admin-1", action: "ADMIN_LOGIN_LOCKED", resourceType: "User" }),
    }));
  });

  // This case verifies expired lockouts reset failedLoginAttempts to 1 on the next failure across customer and admin login.
  it("resets expired lockout counters to a fresh 5-attempt window on first retry", async () => {
    const { POST: customerLogin } = await import("@/app/api/auth/login/route");
    const { POST: adminLogin } = await import("@/app/api/auth/admin/login/route");
    const expiredLock = new Date(Date.now() - 60_000);

    // Customer retry after expired lockout records attempt 1 with no immediate re-lock.
    mocks.userFindUnique.mockResolvedValueOnce({
      id: "cust-1",
      name: "Jane",
      email: "jane@example.com",
      role: "CUSTOMER",
      isActive: true,
      passwordHash: "hash",
      failedLoginAttempts: 5,
      lockedUntil: expiredLock,
    });
    mocks.verifyPassword.mockResolvedValueOnce(false);
    const custRes = await customerLogin(makeRequest("http://localhost/api/auth/login", "POST", { email: "jane@example.com", password: "wrong" }));
    expect(custRes.status).toBe(401);
    expect(mocks.userUpdate).toHaveBeenCalledWith({
      where: { id: "cust-1" },
      data: { failedLoginAttempts: 1, lockedUntil: null },
    });

    // Admin retry after expired lockout records attempt 1 and ADMIN_LOGIN_FAILED (not locked).
    mocks.userFindUnique.mockResolvedValueOnce({
      id: "admin-1",
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
      isActive: true,
      passwordHash: "hash",
      totpEnabled: true,
      totpSecret: "enc",
      failedLoginAttempts: 5,
      lockedUntil: expiredLock,
    });
    mocks.verifyPassword.mockResolvedValueOnce(false);
    const adminRes = await adminLogin(makeRequest("http://localhost/api/auth/admin/login", "POST", { email: "admin@example.com", password: "wrong" }));
    expect(adminRes.status).toBe(401);
    expect(mocks.userUpdate).toHaveBeenLastCalledWith({
      where: { id: "admin-1" },
      data: { failedLoginAttempts: 1, lockedUntil: null },
    });
    expect(mocks.auditCreate).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ adminId: "admin-1", action: "ADMIN_LOGIN_FAILED" }),
    }));
  });

  // This case verifies admin/login decrypts an existing unenrolled TOTP secret only once.
  it("decrypts existing unenrolled TOTP secret once in /api/auth/admin/login", async () => {
    const { POST: adminLogin } = await import("@/app/api/auth/admin/login/route");
    mocks.userFindUnique.mockResolvedValueOnce({
      id: "admin-1",
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
      isActive: true,
      passwordHash: "hash",
      totpEnabled: false,
      totpSecret: "already-encrypted",
      failedLoginAttempts: 0,
      lockedUntil: null,
    });
    const res = await adminLogin(makeRequest("http://localhost/api/auth/admin/login", "POST", { email: "admin@example.com", password: "CorrectPassword1!" }));
    expect(res.status).toBe(200);
    expect(mocks.decryptTotpSecret).toHaveBeenCalledTimes(1);
    expect(await res.json()).toMatchObject({ data: { requires2faSetup: true, manualKey: "DECRYPTED-SECRET" } });
  });

  // This case verifies writeAdminAuditLog persists sanitized before/after columns and rejects IP/UA keys in either.
  it("persists sanitized before and after columns in writeAdminAuditLog with zero IP/UA data", async () => {
    const { writeAdminAuditLog } = await import("@/server/audit");
    await writeAdminAuditLog({
      adminId: "admin-1",
      action: "PRODUCT_UPDATED",
      entityType: "Product",
      entityId: "prod-1",
      before: { priceLkr: 3500, description: "Old cotton tee" },
      after: { priceLkr: 4000, description: "Updated cotton tee" },
    });
    expect(mocks.auditCreate).toHaveBeenCalledWith({
      data: {
        adminId: "admin-1",
        attemptedEmail: null,
        action: "PRODUCT_UPDATED",
        resourceType: "Product",
        resourceId: "prod-1",
        before: { priceLkr: 3500, description: "Old cotton tee" },
        after: { priceLkr: 4000, description: "Updated cotton tee" },
      },
    });

    await expect(
      writeAdminAuditLog({
        adminId: "admin-1",
        action: "PRODUCT_UPDATED",
        entityType: "Product",
        before: { ip: "127.0.0.1" },
        after: { priceLkr: 4000 },
      }),
    ).rejects.toThrow();

    await expect(
      writeAdminAuditLog({
        adminId: "admin-1",
        action: "PRODUCT_UPDATED",
        entityType: "Product",
        before: { priceLkr: 3500 },
        after: { "user-agent": "Mozilla/5.0" },
      }),
    ).rejects.toThrow();
  });

  // This case verifies PUT /api/admin/products/[id] reads before inside $transaction and writes before/after columns.
  it("reads product before snapshot inside $transaction and audits before/after columns on PUT", async () => {
    const { PUT } = await import("@/app/api/admin/products/[id]/route");
    const cuid = "c123456789012345678901234";
    const beforeRecord = { id: cuid, name: "Old Tee", priceLkr: 3500, isActive: true, variants: [] };
    const afterRecord = { id: cuid, name: "New Tee", priceLkr: 4200, isActive: true, variants: [] };

    mocks.productFindUnique.mockResolvedValueOnce(beforeRecord);
    mocks.productUpdate.mockResolvedValueOnce({ priceLkr: 4200 });
    mocks.productFindUniqueOrThrow.mockResolvedValueOnce(afterRecord);

    const res = await PUT(
      makeRequest(`http://localhost/api/admin/products/${cuid}`, "PUT", { name: "New Tee", priceLkr: 4200 }),
      { params: Promise.resolve({ id: cuid }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.auditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        adminId: "admin-1",
        action: "PRODUCT_UPDATED",
        resourceType: "Product",
        resourceId: cuid,
        before: beforeRecord,
        after: afterRecord,
      }),
    });
  });
});
