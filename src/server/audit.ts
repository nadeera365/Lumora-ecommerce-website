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
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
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
    // This exact match for short keys avoids false positives such as "description" containing "ip".
    if (normalizedKey === "ip" || forbiddenDetailKeys.some((forbidden) => forbidden !== "ip" && normalizedKey.includes(forbidden))) {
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
export async function writeAdminAuditLog(input: AdminAuditInput, client: Pick<Prisma.TransactionClient, "adminAuditLog"> = prisma): Promise<void> {
  // This block sanitizes optional before/after snapshots while staying backward-compatible with details.
  const sanitizedBefore = input.before ? sanitizeAuditDetails(input.before) : undefined;
  const sanitizedAfter =
    input.after !== undefined
      ? input.after
        ? sanitizeAuditDetails(input.after)
        : undefined
      : sanitizeAuditDetails(input.details ?? {});

  // This insert guarantees actor and resource fields are server-owned audit values.
  await client.adminAuditLog.create({
    data: {
      adminId: input.adminId ?? null,
      attemptedEmail: input.attemptedEmail ?? null,
      action: input.action,
      resourceType: input.entityType,
      resourceId: input.entityId,
      ...(sanitizedBefore !== undefined ? { before: sanitizedBefore } : {}),
      ...(sanitizedAfter !== undefined ? { after: sanitizedAfter } : {}),
    },
  });
}
