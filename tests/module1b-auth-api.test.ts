// This suite verifies auth payload schemas and route handler behavior with mocked persistence.
import { beforeEach, describe, expect, it, vi } from "vitest";

// This setup makes the database and security dependencies deterministic in route tests.
const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), setCookie: vi.fn(), sign: vi.fn(), hash: vi.fn(), verify: vi.fn(),
  getCurrentUser: vi.fn(), audit: vi.fn(), generateTotp: vi.fn(), verifyTotp: vi.fn(), readCookie: vi.fn(), verifyJwt: vi.fn(),
}));

// These mocks isolate the handlers from Next request storage and PostgreSQL.
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique, create: mocks.create, update: mocks.update } } }));
vi.mock("@/lib/auth", () => ({ hashPassword: mocks.hash, verifyPassword: mocks.verify, setAuthCookie: mocks.setCookie, readAuthCookie: mocks.readCookie, clearAuthCookie: vi.fn(), clearTwoFactorCookie: vi.fn() }));
vi.mock("@/lib/jwt", () => ({ signLumoraJwt: mocks.sign, verifyLumoraJwt: mocks.verifyJwt, SESSION_COOKIE_NAME: "lumora_session", TWO_FACTOR_COOKIE_NAME: "lumora_2fa" }));
vi.mock("@/lib/totp", () => ({ generateTotpEnrollment: mocks.generateTotp, createTotpEnrollment: mocks.generateTotp, decryptTotpSecret: vi.fn(() => "secret"), verifyTotpCode: mocks.verifyTotp }));
vi.mock("@/server/audit", () => ({ writeAdminAuditLog: mocks.audit }));
vi.mock("@/server/guards", () => ({ getCurrentUser: mocks.getCurrentUser }));

// This group resets shared mocks before each isolated API scenario.
beforeEach(() => {
  vi.clearAllMocks();
  mocks.hash.mockResolvedValue("argon2-hash");
  mocks.verify.mockResolvedValue(true);
  mocks.sign.mockResolvedValue("signed-token");
  mocks.setCookie.mockResolvedValue(undefined);
  mocks.audit.mockResolvedValue(undefined);
  mocks.update.mockResolvedValue({});
});

// This helper creates a JSON Request compatible with Next route handlers.
const request = (body: unknown) => new Request("http://localhost/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

// This group checks strict schema behavior and endpoint outcomes.
describe("module 1B auth API", () => {
  it("normalizes registration email and enforces strong passwords", async () => {
    const { registerSchema, loginSchema, adminLoginSchema, confirm2faSchema } = await import("@/server/validations/auth");
    expect(registerSchema.parse({ name: "Jo Doe", email: "JO@EXAMPLE.COM", password: "Strong1!" }).email).toBe("jo@example.com");
    expect(registerSchema.safeParse({ name: "Jo", email: "a@example.com", password: "weak" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "x@example.com", password: "x", extra: true }).success).toBe(false);
    expect(adminLoginSchema.safeParse({ email: "x@example.com", password: "x", totpCode: "123" }).success).toBe(false);
    expect(confirm2faSchema.safeParse({ totpCode: "123456" }).success).toBe(true);
  });

  it("registers a customer and rejects duplicate email", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    mocks.findUnique.mockResolvedValueOnce(null);
    mocks.create.mockResolvedValueOnce({ id: "c1", name: "Jo Doe", email: "jo@example.com", role: "CUSTOMER" });
    let response = await POST(request({ name: "Jo Doe", email: "JO@example.com", password: "Strong1!" }));
    expect(response.status).toBe(201);
    expect(mocks.hash).toHaveBeenCalledWith("Strong1!");
    mocks.findUnique.mockResolvedValueOnce({ id: "c1" });
    response = await POST(request({ name: "Jo Doe", email: "jo@example.com", password: "Strong1!" }));
    expect(response.status).toBe(409);
  });

  it("locks a customer account on the fifth failed password", async () => {
    const { POST } = await import("@/app/api/auth/login/route");
    mocks.findUnique.mockResolvedValue({ id: "c1", role: "CUSTOMER", isActive: true, failedLoginAttempts: 4, lockedUntil: null, passwordHash: "h" });
    mocks.verify.mockResolvedValue(false);
    const response = await POST(request({ email: "jo@example.com", password: "bad" }));
    expect(response.status).toBe(401);
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ failedLoginAttempts: 5, lockedUntil: expect.any(Date) }) }));
  });

  it("supports admin enrollment and TOTP validation flows", async () => {
    const { POST } = await import("@/app/api/auth/admin/login/route");
    mocks.findUnique.mockResolvedValue({ id: "a1", role: "ADMIN", isActive: true, email: "a@example.com", name: "Admin", passwordHash: "h", failedLoginAttempts: 0, lockedUntil: null, totpEnabled: false, totpSecret: null });
    mocks.generateTotp.mockResolvedValue({ encryptedSecret: "enc", secret: "manual", qrDataUrl: "data:image/png;base64,abc" });
    let response = await POST(request({ email: "a@example.com", password: "Correct1!" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_2FA_CHALLENGE" }));

    mocks.findUnique.mockResolvedValue({ id: "a1", role: "ADMIN", isActive: true, email: "a@example.com", name: "Admin", passwordHash: "h", failedLoginAttempts: 0, lockedUntil: null, totpEnabled: true, totpSecret: "enc" });
    mocks.verifyTotp.mockReturnValue(false);
    response = await POST(request({ email: "a@example.com", password: "Correct1!", totpCode: "123456" }));
    expect(response.status).toBe(401);
    mocks.verifyTotp.mockReturnValue(true);
    response = await POST(request({ email: "a@example.com", password: "Correct1!", totpCode: "123456" }));
    expect(response.status).toBe(200);
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_LOGIN_SUCCESS" }));
  });

  it("logs unknown-email admin login attempts without an admin ID or metadata", async () => {
    const { POST } = await import("@/app/api/auth/admin/login/route");
    mocks.findUnique.mockResolvedValue(null);
    const response = await POST(request({ email: "unknown@example.com", password: "WrongPassword1!" }));
    expect(response.status).toBe(401);
    expect(mocks.audit).toHaveBeenCalledWith({
      attemptedEmail: "unknown@example.com",
      action: "ADMIN_LOGIN_FAILED",
      entityType: "User",
    });
  });

  it("confirms admin 2FA enrollment from the short-lived challenge cookie", async () => {
    const { POST } = await import("@/app/api/auth/admin/2fa/confirm/route");
    mocks.readCookie.mockResolvedValue("challenge-token");
    mocks.verifyJwt.mockResolvedValue({ userId: "a1", role: "ADMIN", tokenType: "2fa_challenge" });
    mocks.findUnique.mockResolvedValue({ id: "a1", email: "a@example.com", name: "Admin", role: "ADMIN", isActive: true, totpSecret: "encrypted" });
    mocks.verifyTotp.mockReturnValue(true);
    const response = await POST(request({ totpCode: "123456" }));
    expect(response.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ totpEnabled: true }) }));
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_2FA_ENABLED" }));
  });

  it("returns unauthorized or the authenticated safe profile from /me", async () => {
    const { GET } = await import("@/app/api/auth/me/route");
    mocks.getCurrentUser.mockResolvedValueOnce(null);
    expect((await GET()).status).toBe(401);
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "c1", name: "Jo", email: "jo@example.com", role: "CUSTOMER", isActive: true });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { id: "c1", role: "CUSTOMER" } });
  });
});
