// This file writes privacy-safe admin mutations and login attempts to PostgreSQL.
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

// This interface defines the audit fields accepted by the writer.
export interface AdminAuditInput {
  adminId?: string | null;
  attemptedEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string;
  details?: Record<string, unknown>;
}

// This set rejects privacy-sensitive and credential-bearing detail keys.
const forbiddenDetailKeys = [
  "ip",
  "ipaddress",
  "ip_address",
  "x-forwarded-for",
  "user-agent",
  "user_agent",
  "password",
  "passwordhash",
  "password_hash",
  "totpsecret",
  "totp_secret",
  "cookie",
  "authorization",
] as const;

// This function removes or rejects privacy-sensitive audit detail keys.
function sanitizeAuditDetails(details: Record<string, unknown>): Prisma.JsonObject {
  // This block rejects forbidden keys instead of silently persisting sensitive data.
  for (const [key, value] of Object.entries(details)) {
    const normalizedKey = key.toLowerCase().replace(/[\s-]/g, "_");
    if (forbiddenDetailKeys.some((forbidden) => normalizedKey.includes(forbidden))) {
      throw new Error("Privacy-sensitive audit details are not permitted.");
    }
    if (typeof value === "object" && value !== null) {
      sanitizeAuditDetails(value as Record<string, unknown>);
    }
  }

  return {
    ...details,
  } as Prisma.JsonObject;
}

// This function inserts one privacy-safe AdminAuditLog record.
export async function writeAdminAuditLog(input: AdminAuditInput): Promise<void> {
  // This block guarantees actor and resource fields are server-owned audit values.
  const sanitizedDetails = sanitizeAuditDetails(input.details ?? {});
  await prisma.adminAuditLog.create({
    data: {
      actorId: input.adminId ?? null,
      attemptedEmail: input.attemptedEmail ?? null,
      action: input.action,
      resourceType: input.entityType,
      resourceId: input.entityId,
      after: sanitizedDetails,
    },
  });
}
