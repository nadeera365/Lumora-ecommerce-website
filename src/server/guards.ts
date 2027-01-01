// This file provides Node-only authentication and backend RBAC guards.
import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { readAuthCookie, verifyPassword } from "@/lib/auth";
import { verifyLumoraJwt } from "@/lib/jwt";
import type { UserRole } from "@prisma/client";

// This type describes the active database user exposed to server guards.
export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  city: string | null;
  role: UserRole;
  isActive: boolean;
  totpEnabled: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
}

// This error represents an unauthenticated backend request.
export class UnauthorizedError extends Error {
  constructor(message = "Authentication required.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

// This error represents an authenticated request without required permissions.
export class ForbiddenError extends Error {
  constructor(message = "Forbidden.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

// This internal helper reads the session cookie, verifies the JWT, and queries PostgreSQL directly.
async function loadCurrentUserUncached(): Promise<CurrentUser | null> {
  // This block never trusts cookie role or active flags without a database check.
  const token = await readAuthCookie();
  if (!token) return null;

  try {
    const payload = await verifyLumoraJwt(token);
    if (payload.tokenType !== "session") return null;
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        address: true,
        city: true,
        role: true,
        isActive: true,
        totpEnabled: true,
        failedLoginAttempts: true,
        lockedUntil: true,
      },
    });

    if (!user || !user.isActive) return null;
    if (user.role !== payload.role) return null;
    return user;
  } catch {
    // This block converts invalid or expired sessions into an unauthenticated state.
    return null;
  }
}

// This per-request cache deduplicates repeated Server Component lookups across layout and page trees.
const loadCachedCurrentUser = cache(loadCurrentUserUncached);

// This function returns the active verified user, deduplicated within a single RSC render request.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  // This call shares one database lookup across RootLayout and nested layouts or pages per request.
  return loadCachedCurrentUser();
}

// This function bypasses React request caching when a mutation needs a fresh post-update user read.
export async function getFreshCurrentUser(): Promise<CurrentUser | null> {
  // This call executes an uncached database verification against PostgreSQL.
  return loadCurrentUserUncached();
}

// This function requires a valid active authenticated user.
export async function requireAuth(): Promise<CurrentUser> {
  // This block throws a typed unauthorized error for missing or invalid sessions.
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

// This function requires an active, 2FA-enabled administrator.
export async function requireAdmin(): Promise<CurrentUser> {
  // This block verifies role, active status, and TOTP enablement on the backend.
  const user = await requireAuth();
  if (user.role !== "ADMIN") throw new ForbiddenError();
  if (!user.isActive) throw new ForbiddenError();
  if (!user.totpEnabled) throw new ForbiddenError("Administrator two-factor authentication is required.");
  return user;
}

// This helper verifies a password without exposing account existence details.
export async function authenticatePassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  // This block delegates Argon2id verification to the auth module.
  return verifyPassword(password, passwordHash);
}
