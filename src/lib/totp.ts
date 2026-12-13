// This file encrypts TOTP secrets and creates/verifies authenticator challenges.
import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { authenticator } from "otplib";
import QRCode from "qrcode";
import { env } from "@/lib/env";

// This constant identifies AES-GCM encryption and the authenticated payload format.
const ALGORITHM = "aes-256-gcm";
const GCM_IV_LENGTH = 12;

// This function derives a stable 32-byte key from the environment encryption key.
function deriveEncryptionKey(): Buffer {
  // This block uses a fixed application salt so encrypted values remain stable.
  return scryptSync(env.TOTP_ENCRYPTION_KEY, "lumora-totp-v1", 32);
}

// This function encrypts a TOTP secret for database storage.
export function encryptTotpSecret(secret: string): string {
  // This block produces iv, authentication tag, and ciphertext separated by dots.
  const iv = randomBytes(GCM_IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, deriveEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [iv.toString("base64url"), authTag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

// This function decrypts an AES-GCM TOTP secret.
export function decryptTotpSecret(encryptedSecret: string): string {
  // This block rejects malformed values and values with invalid authentication tags.
  const parts = encryptedSecret.split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted TOTP secret.");
  const [ivPart, tagPart, ciphertextPart] = parts;
  const decipher = createDecipheriv(
    ALGORITHM,
    deriveEncryptionKey(),
    Buffer.from(ivPart, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextPart, "base64url")),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}

// This interface describes a new TOTP enrollment.
export interface TotpEnrollment {
  secret: string;
  encryptedSecret: string;
  otpauthUri: string;
  qrDataUrl: string;
}

// This function generates a TOTP secret, URI, encrypted secret, and QR image.
export async function generateTotpEnrollment(
  accountName: string,
  issuer = "Lumora",
): Promise<TotpEnrollment> {
  // This block creates an authenticator-compatible enrollment for the account.
  const secret = authenticator.generateSecret();
  const otpauthUri = authenticator.keyuri(accountName, issuer, secret);
  return {
    secret,
    encryptedSecret: encryptTotpSecret(secret),
    otpauthUri,
    qrDataUrl: await QRCode.toDataURL(otpauthUri),
  };
}

// This function recreates enrollment QR data for a previously stored secret.
export async function createTotpEnrollment(secret: string, accountName: string, issuer = "Lumora") {
  // This block derives the authenticator URI and QR code without rotating the key.
  const otpauthUri = authenticator.keyuri(accountName, issuer, secret);
  return { secret, otpauthUri, qrDataUrl: await QRCode.toDataURL(otpauthUri) };
}

// This function verifies a six-digit TOTP code for an encrypted stored secret.
export function verifyTotpCode(encryptedSecret: string, code: string): boolean {
  // This block validates exactly six digits before checking the current TOTP window.
  if (!/^\d{6}$/.test(code)) return false;
  const secret = decryptTotpSecret(encryptedSecret);
  return authenticator.check(code, secret);
}
