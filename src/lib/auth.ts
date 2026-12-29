// This file provides Node-only Argon2id hashing and secure cookie helpers.
import "server-only";
import { hash, verify } from "@node-rs/argon2";
import { cookies } from "next/headers";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  TWO_FACTOR_COOKIE_NAME,
  type LumoraJwtPayload,
} from "@/lib/jwt";

// This function hashes a password using Argon2id.
export async function hashPassword(password: string): Promise<string> {
  // This block uses a memory-hard Argon2id profile for password storage.
  return hash(password, {
    algorithm: 2,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

// This function verifies a password against an Argon2id hash.
export async function verifyPassword(password: string, encodedHash: string): Promise<boolean> {
  // This block delegates constant-time verification to Argon2.
  return verify(encodedHash, password);
}

// This function reads a named Lumora authentication cookie.
export async function readAuthCookie(name: string = SESSION_COOKIE_NAME): Promise<string | null> {
  // This block returns only the raw signed token value.
  const cookieStore = await cookies();
  return cookieStore.get(name)?.value ?? null;
}

// This function sets a signed Lumora JWT cookie.
export async function setAuthCookie(
  name: string,
  token: string,
  payload: LumoraJwtPayload,
): Promise<void> {
  // This block attaches secure SameSite and lifetime options.
  const cookieStore = await cookies();
  cookieStore.set(name, token, getSessionCookieOptions(payload.role, payload.tokenType));
}

// This function clears a Lumora authentication cookie.
export async function clearAuthCookie(name: string = SESSION_COOKIE_NAME): Promise<void> {
  // This block expires the cookie at the application root.
  const cookieStore = await cookies();
  cookieStore.set(name, "", {
    httpOnly: true,
    sameSite: "strict",
    secure: true,
    path: "/",
    maxAge: 0,
  });
}

// This function clears the short-lived 2FA challenge cookie.
export async function clearTwoFactorCookie(): Promise<void> {
  // This block delegates challenge cookie removal to the shared clear helper.
  await clearAuthCookie(TWO_FACTOR_COOKIE_NAME);
}
