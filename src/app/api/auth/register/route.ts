// This route registers a customer and issues a secure session after persistence.
import { prisma } from "@/lib/prisma";
import { hashPassword, setAuthCookie } from "@/lib/auth";
import { signLumoraJwt } from "@/lib/jwt";
import { fail, ok } from "@/lib/api-response";
import { rejectCrossOrigin } from "@/server/origin";
import { registerSchema } from "@/server/validations/auth";

// This handler validates, deduplicates, hashes, and creates a customer account.
export async function POST(request: Request) {
  // This check blocks cross-origin registration submissions.
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  // This block rejects malformed payloads before database access.
  const parsed = registerSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("VALIDATION_ERROR", "Valid registration details are required.", 400);
  const { name, email, password } = parsed.data;

  // This query checks only account existence for the normalized email.
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) return fail("EMAIL_EXISTS", "An account with this email already exists.", 409);

  // This block creates only a customer and returns no credential fields.
  try {
    const user = await prisma.user.create({ data: { name, email, passwordHash: await hashPassword(password), role: "CUSTOMER" }, select: { id: true, name: true, email: true, role: true } });
    const token = await signLumoraJwt({ userId: user.id, role: "CUSTOMER", tokenType: "session" });
    await setAuthCookie("lumora_session", token, { userId: user.id, role: "CUSTOMER", tokenType: "session" });
    return ok(user, 201);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to create account.", 500);
  }
}
