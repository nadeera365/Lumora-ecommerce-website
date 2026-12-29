"use client";

// This page creates customer accounts through the validated registration endpoint.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from "@/components/ui";

// This component submits customer details and reports validation or conflict errors.
export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // This handler posts the form to the backend without persisting credentials in browser storage.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: form.get("name"), email: form.get("email"), password: form.get("password"), confirmPassword: form.get("confirmPassword") }) });
    const result = await response.json();
    if (response.ok) router.push("/account");
    else setError(result.error?.message ?? "Unable to create your account.");
    setBusy(false);
  }
  return <main className="grid min-h-screen place-items-center bg-background p-4"><Card className="w-full max-w-md"><CardHeader><CardTitle>Create your account</CardTitle><p className="mt-2 text-sm text-muted">Join Lumora for a more personal shopping experience.</p></CardHeader><CardContent><form onSubmit={submit} className="grid gap-5"><Input label="Full name" name="name" autoComplete="name" required minLength={2} /><Input label="Email" name="email" type="email" autoComplete="email" required /><Input label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} /><Input label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} />{error ? <p role="alert" className="rounded-xl bg-danger-bg p-3 text-sm text-danger">{error}</p> : null}<Button type="submit" disabled={busy}>{busy ? "Creating account…" : "Create account"}</Button><p className="text-center text-sm text-muted">Already registered? <Link className="font-semibold text-accent" href="/login">Sign in</Link></p></form></CardContent></Card></main>;
}
