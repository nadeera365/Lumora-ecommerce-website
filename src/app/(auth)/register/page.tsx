"use client";

// This page creates customer accounts through the validated registration endpoint in a blurred editorial shell.
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useOptionalCustomerAuthModal, type CustomerSessionUser } from "@/components/auth/CustomerAuthModalContext";
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from "@/components/ui";

// This helper extracts only safe public user fields from a registration response payload.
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

// This component submits customer details and reports validation or conflict errors without browser token storage.
export default function RegisterPage() {
  const router = useRouter();
  const authModal = useOptionalCustomerAuthModal();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // This handler posts the form to the backend without persisting credentials in browser storage.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          password: form.get("password"),
          confirmPassword: form.get("confirmPassword"),
        }),
      });
      const result = await response.json().catch(() => null);
      if (response.ok) {
        // This block syncs client auth/cart providers before redirecting to the protected customer account.
        const safeUser = extractSafeSessionUser(result?.data);
        if (safeUser) authModal?.markAuthenticated(safeUser);
        router.refresh?.();
        router.push("/account");
        return;
      }
      setError(result?.error?.message ?? "Unable to create your account.");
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
              Create your account
            </CardTitle>
            <p className="mt-1.5 text-xs leading-5 text-muted">
              Join Lumora for a more personal shopping experience.
            </p>

            {/* This segmented bar mirrors the storefront modal tab switch for direct route navigation. */}
            <div className="mt-4 grid grid-cols-2 rounded-full border border-border bg-background p-1 text-center text-xs font-bold uppercase tracking-[0.14em]">
              <Link
                href="/login"
                className="grid h-9 place-items-center rounded-full text-muted transition hover:text-primary"
              >
                Sign In
              </Link>
              <span className="grid h-9 place-items-center rounded-full bg-primary text-primary-foreground">
                Create Account
              </span>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={submit} className="grid gap-4">
              <Input label="Full name" name="name" autoComplete="name" required minLength={2} />
              <Input label="Email" name="email" type="email" autoComplete="email" required />
              <Input label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} />
              <Input label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} />
              {error ? (
                <p role="alert" className="rounded-xl border border-border bg-danger-bg p-3 text-sm text-danger">
                  {error}
                </p>
              ) : null}
              <Button type="submit" fullWidth disabled={busy}>
                {busy ? "Creating account…" : "Create account"}
              </Button>
              <p className="text-center text-sm text-muted">
                Already registered?{" "}
                <Link className="font-semibold text-accent hover:underline" href="/login">
                  Sign in
                </Link>
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
