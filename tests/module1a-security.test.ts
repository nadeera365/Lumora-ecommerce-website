// This suite verifies core password, token, TOTP encryption, cookie, and audit privacy controls.
import { beforeAll, describe, expect, it, vi } from "vitest";

// This mock treats Next's server-only marker as a build-time guard during Node tests.
vi.mock("server-only", () => ({}));

// This setup provides valid test-only secrets before importing validated modules.
beforeAll(() => {
  process.env.JWT_SECRET = "test-jwt-secret-that-is-at-least-32-characters-long";
  process.env.TOTP_ENCRYPTION_KEY = "test-totp-encryption-key-at-least-32-characters";
  process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
  process.env.PAYHERE_MERCHANT_ID = "test";
  process.env.PAYHERE_MERCHANT_SECRET = "test";
  process.env.PAYHERE_MODE = "sandbox";
  process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
  process.env.INITIAL_ADMIN_NAME = "Test Admin";
  process.env.INITIAL_ADMIN_EMAIL = "admin@example.test";
  process.env.INITIAL_ADMIN_PASSWORD = "StrongTestPassword1!";
});

// This group checks real crypto helpers and privacy-safe audit fields.
describe("module 1A security", () => {
  it("hashes passwords with Argon2id and verifies them", async () => {
    const { hashPassword, verifyPassword } = await import("@/lib/auth");
    const encoded = await hashPassword("SecurePassword1!");
    expect(encoded).toContain("$argon2id$");
    await expect(verifyPassword("SecurePassword1!", encoded)).resolves.toBe(true);
    await expect(verifyPassword("wrong", encoded)).resolves.toBe(false);
  });

  it("signs JWTs and rejects tampering", async () => {
    const { signLumoraJwt, verifyLumoraJwt } = await import("@/lib/jwt");
    const token = await signLumoraJwt({ userId: "user-1", role: "CUSTOMER", tokenType: "session" });
    await expect(verifyLumoraJwt(token)).resolves.toMatchObject({ userId: "user-1" });
    // This block flips the first non-padding character of the HS256 signature segment deterministically.
    const [header, payload, signature] = token.split(".");
    const tamperedSignature = `${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`;
    await expect(verifyLumoraJwt(`${header}.${payload}.${tamperedSignature}`)).rejects.toThrow();
  });

  it("encrypts TOTP secrets with authenticated AES-GCM and verifies codes", async () => {
    const { authenticator } = await import("otplib");
    const { decryptTotpSecret, encryptTotpSecret, verifyTotpCode } = await import("@/lib/totp");
    const secret = authenticator.generateSecret();
    const encrypted = encryptTotpSecret(secret);
    expect(encrypted).not.toContain(secret);
    expect(decryptTotpSecret(encrypted)).toBe(secret);
    expect(verifyTotpCode(encrypted, authenticator.generate(secret))).toBe(true);
    expect(() => decryptTotpSecret(`${encrypted}x`)).toThrow();
  });

  it("uses HttpOnly and Strict cookie flags and keeps audit data IP-free", async () => {
    const { getSessionCookieOptions } = await import("@/lib/jwt");
    expect(getSessionCookieOptions("CUSTOMER", "session")).toMatchObject({ httpOnly: true, sameSite: "strict", secure: true });
    const create = vi.fn();
    vi.doMock("@/lib/prisma", () => ({ prisma: { adminAuditLog: { create } } }));
    const { writeAdminAuditLog } = await import("@/server/audit");
    await writeAdminAuditLog({ adminId: "admin-1", attemptedEmail: "admin@example.test", action: "ADMIN_LOGIN_SUCCESS", entityType: "User" });
    expect(create.mock.calls[0][0].data).not.toHaveProperty("ip");
    expect(create.mock.calls[0][0].data).not.toHaveProperty("userAgent");
  });
});
