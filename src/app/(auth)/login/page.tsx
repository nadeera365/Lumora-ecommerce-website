"use client";

// This page signs customers in through the server-owned authentication endpoint in a blurred editorial shell.
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useOptionalCustomerAuthModal, type CustomerSessionUser } from "@/components/auth/CustomerAuthModalContext";
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from "@/components/ui";

// This helper validates optional ?next= redirects to safe relative paths and blocks open redirects.
function resolveSafeNextPath(rawNext: string | null): string {
  if (!rawNext) return "/account";
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/account";
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) return "/account";
  const pathSegment = trimmed.split(/[?#]/, 1)[0];
  if (pathSegment.includes(":")) return "/account";
  return trimmed;
}

// This helper extracts only safe public user fields from an authentication response payload.
function extractSafeSessionUser(payload: unknown): CustomerSessionUser | null {
  if (!payload || typeof payload !== "object") return null;
  const candidate = payload as Record<string, unknown>;
  if (typeof candidate.id !== "string" || !candidate.id) return null;
  return {
    id: candidate.id,
    name: typeof candidate.name === "string" ? candidate.name : "",
    email: typeof candidate.email === "string" ? candidate.email : "",
    role: candidate.role === "ADMIN" ? "ADMIN" : "CUSTOMER",
  };
}

// This component validates credentials and displays safe API errors without browser token storage.
export default function LoginPage() {
  const router = useRouter();
  const authModal = useOptionalCustomerAuthModal();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // This handler sends credentials only to the login route and follows success on the server response.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const result = await response.json().catch(() => null);
      if (response.ok) {
        // This block syncs client auth/cart providers and navigates only to a validated relative destination.
        const safeUser = extractSafeSessionUser(result?.data);
        if (safeUser) authModal?.markAuthenticated(safeUser);
        const rawNext = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null;
        const nextPath = resolveSafeNextPath(rawNext);
        router.refresh?.();
        router.push(nextPath);
        return;
      }
      setError(result?.error?.message ?? "Unable to sign in. Please try again.");
    } catch {
      // This branch recovers cleanly from network failures without stranding the submit button.
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-primary/90 p-4 backdrop-blur-xl">
      <div className="relative z-10 grid w-full max-w-md gap-4">
        <Link
          href="/"
          className="inline-flex w-fit items-center gap-2 rounded-full border border-primary-foreground/25 bg-primary/50 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-primary-foreground backdrop-blur-md transition hover:border-accent"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to store
        </Link>

        <Card className="w-full border-border bg-surface/95 shadow-2xl">
          <CardHeader className="pb-4">
            <p className="font-display text-sm font-extrabold uppercase tracking-[0.18em] text-accent">
              LUMORA.
            </p>
            <CardTitle className="mt-1 font-display text-3xl font-extrabold uppercase tracking-tight text-primary">
              Welcome back
            </CardTitle>
            <p className="mt-1.5 text-xs leading-5 text-muted">
              Sign in to view your Lumora account, saved cart, and orders.
            </p>

            {/* This segmented bar mirrors the storefront modal tab switch for direct route navigation. */}
            <div className="mt-4 grid grid-cols-2 rounded-full border border-border bg-background p-1 text-center text-xs font-bold uppercase tracking-[0.14em]">
              <span className="grid h-9 place-items-center rounded-full bg-primary text-primary-foreground">
                Sign In
              </span>
              <Link
                href="/register"
                className="grid h-9 place-items-center rounded-full text-muted transition hover:text-primary"
              >
                Create Account
              </Link>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={submit} className="grid gap-4">
              <Input label="Email" name="email" type="email" autoComplete="email" required />
              <Input label="Password" name="password" type="password" autoComplete="current-password" required />
              {error ? (
                <p role="alert" className="rounded-xl border border-border bg-danger-bg p-3 text-sm text-danger">
                  {error}
                </p>
              ) : null}
              <Button type="submit" fullWidth disabled={busy}>
                {busy ? "Signing in…" : "Sign in"}
              </Button>
              <p className="text-center text-sm text-muted">
                New to Lumora?{" "}
                <Link className="font-semibold text-accent hover:underline" href="/register">
                  Create an account
                </Link>
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
