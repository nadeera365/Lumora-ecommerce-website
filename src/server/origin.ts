// This file provides shared cross-origin protection for state-changing API routes.
import { fail } from "@/lib/api-response";

// This function rejects requests whose Origin header does not match the configured or request origin.
export function rejectCrossOrigin(request: Request): Response | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  // This block builds the set of allowed same-origin values without inspecting IP or device headers.
  const allowed = new Set<string>([new URL(request.url).origin]);
  try {
    if (process.env.NEXT_PUBLIC_APP_URL) allowed.add(new URL(process.env.NEXT_PUBLIC_APP_URL).origin);
  } catch {
    /* invalid configured URL is ignored */
  }
  return allowed.has(origin) ? null : fail("FORBIDDEN", "Cross-origin requests are not allowed.", 403);
}
