// This file signs and verifies Lumora JWTs using only Edge-compatible jose APIs.
import { SignJWT } from "jose/jwt/sign";
import { jwtVerify } from "jose/jwt/verify";
import type { JWTPayload } from "jose";

// This type identifies session and two-factor challenge tokens.
export type LumoraTokenType = "session" | "2fa_challenge";

// This interface defines the application-owned JWT payload.
export interface LumoraJwtPayload extends JWTPayload {
  userId: string;
  role: "CUSTOMER" | "ADMIN";
  tokenType: LumoraTokenType;
}

// This constant names the browser cookie that carries Lumora sessions.
export const SESSION_COOKIE_NAME = "lumora_session";

// This constant names the short-lived cookie used between password and TOTP verification.
export const TWO_FACTOR_COOKIE_NAME = "lumora_2fa";

// This function obtains the signing secret without importing Node-only modules.
function getJwtSecret(): Uint8Array {
  // This block validates the required secret at each Edge signing operation.
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters.");
  }
  return new TextEncoder().encode(secret);
}

// This function selects the correct lifetime for each token type.
function getMaxAgeSeconds(role: LumoraJwtPayload["role"], tokenType: LumoraTokenType): number {
  // This block applies security lifetimes to session and challenge cookies.
  if (tokenType === "2fa_challenge") return 5 * 60;
  if (role === "ADMIN") return 30 * 60;
  return 7 * 24 * 60 * 60;
}

// This function builds secure HttpOnly cookie options for any Lumora token.
export function getSessionCookieOptions(
  role: LumoraJwtPayload["role"],
  tokenType: LumoraTokenType,
) {
  // This block always uses Secure, HttpOnly, root-scoped SameSite Strict cookies.
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: true,
    path: "/",
    maxAge: getMaxAgeSeconds(role, tokenType),
  };
}

// This function signs a Lumora session or 2FA challenge payload.
export async function signLumoraJwt(payload: LumoraJwtPayload): Promise<string> {
  // This block signs application claims with an explicit expiration.
  const maxAge = getMaxAgeSeconds(payload.role, payload.tokenType);
  return new SignJWT({
    userId: payload.userId,
    role: payload.role,
    tokenType: payload.tokenType,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(getJwtSecret());
}

// This function verifies a Lumora JWT and returns typed application claims.
export async function verifyLumoraJwt(token: string): Promise<LumoraJwtPayload> {
  // This block verifies signature and expiration before exposing claims.
  const { payload } = await jwtVerify(token, getJwtSecret(), {
    algorithms: ["HS256"],
  });

  if (
    typeof payload.userId !== "string" ||
    (payload.role !== "CUSTOMER" && payload.role !== "ADMIN") ||
    (payload.tokenType !== "session" && payload.tokenType !== "2fa_challenge")
  ) {
    throw new Error("Invalid Lumora JWT payload.");
  }

  return {
    userId: payload.userId,
    role: payload.role,
    tokenType: payload.tokenType,
  };
}
