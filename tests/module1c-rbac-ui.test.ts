// This suite verifies database-backed customer and administrator guards and privacy-safe login auditing.
import { beforeEach, describe, expect, it, vi } from "vitest";

// These mocks isolate authorization checks and unknown-email audit persistence.
const mocks = vi.hoisted(() => ({ readCookie: vi.fn(), verifyJwt: vi.fn(), findUnique: vi.fn(), audit: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ readAuthCookie: mocks.readCookie, verifyPassword: vi.fn(), setAuthCookie: vi.fn() }));
vi.mock("@/lib/jwt", () => ({ verifyLumoraJwt: mocks.verifyJwt, signLumoraJwt: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique } } }));
vi.mock("@/server/audit", () => ({ writeAdminAuditLog: mocks.audit }));
vi.mock("@/lib/totp", () => ({ createTotpEnrollment: vi.fn(), decryptTotpSecret: vi.fn(), generateTotpEnrollment: vi.fn(), verifyTotpCode: vi.fn() }));

// This setup resets mocks to a valid active customer session.
beforeEach(() => {
  vi.clearAllMocks();
  mocks.readCookie.mockResolvedValue("session-token");
  mocks.verifyJwt.mockResolvedValue({ userId: "user-1", role: "CUSTOMER", tokenType: "session" });
  mocks.findUnique.mockResolvedValue({ id: "user-1", name: "Customer", email: "customer@example.com", phone: null, address: null, city: null, role: "CUSTOMER", isActive: true, totpEnabled: false, failedLoginAttempts: 0, lockedUntil: null });
  mocks.audit.mockResolvedValue(undefined);
});

// This group checks that requireAuth accepts only active verified accounts.
describe("Module 1C RBAC and UI", () => {
  it("allows an active account and rejects missing or inactive sessions", async () => {
    const { getFreshCurrentUser, requireAuth, UnauthorizedError } = await import("@/server/guards");
    await expect(requireAuth()).resolves.toMatchObject({ id: "user-1" });
    await expect(getFreshCurrentUser()).resolves.toMatchObject({ id: "user-1" });
    mocks.readCookie.mockResolvedValueOnce(null);
    await expect(requireAuth()).rejects.toBeInstanceOf(UnauthorizedError);
    mocks.findUnique.mockResolvedValueOnce({ id: "user-1", isActive: false, role: "CUSTOMER" });
    await expect(requireAuth()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("rejects non-admin roles and admins without enabled two-factor auth", async () => {
    const { requireAdmin, ForbiddenError } = await import("@/server/guards");
    await expect(requireAdmin()).rejects.toBeInstanceOf(ForbiddenError);
    mocks.findUnique.mockResolvedValueOnce({ id: "admin-1", name: "Admin", email: "admin@example.com", phone: null, address: null, city: null, role: "ADMIN", isActive: true, totpEnabled: false, failedLoginAttempts: 0, lockedUntil: null });
    mocks.verifyJwt.mockResolvedValue({ userId: "admin-1", role: "ADMIN", tokenType: "session" });
    await expect(requireAdmin()).rejects.toThrow("two-factor");
    mocks.findUnique.mockResolvedValueOnce({ id: "admin-1", name: "Admin", email: "admin@example.com", phone: null, address: null, city: null, role: "ADMIN", isActive: true, totpEnabled: true, failedLoginAttempts: 0, lockedUntil: null });
    await expect(requireAdmin()).resolves.toMatchObject({ role: "ADMIN", totpEnabled: true });
  });

  it("records an unknown admin login email without actor or request metadata", async () => {
    const { POST } = await import("@/app/api/auth/admin/login/route");
    mocks.findUnique.mockResolvedValueOnce(null);
    const response = await POST(new Request("http://localhost/api/auth/admin/login", { method: "POST", body: JSON.stringify({ email: "unknown@example.com", password: "StrongPass1!" }), headers: { "content-type": "application/json" } }));
    expect(response.status).toBe(401);
    expect(mocks.audit).toHaveBeenCalledWith({ attemptedEmail: "unknown@example.com", action: "ADMIN_LOGIN_FAILED", entityType: "User" });
  });
});
