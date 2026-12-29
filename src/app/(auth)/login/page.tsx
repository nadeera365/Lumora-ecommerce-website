"use client";

// This page signs customers in through the server-owned authentication endpoint.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from "@/components/ui";

// This component validates credentials and displays safe API errors.
export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // This handler sends credentials only to the login route and follows success on the server response.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: form.get("email"), password: form.get("password") }) });
    const result = await response.json();
    if (response.ok) router.push("/account");
    else setError(result.error?.message ?? "Unable to sign in. Please try again.");
    setBusy(false);
  }
  return <main className="grid min-h-screen place-items-center bg-background p-4"><Card className="w-full max-w-md"><CardHeader><CardTitle>Welcome back</CardTitle><p className="mt-2 text-sm text-muted">Sign in to view your Lumora account.</p></CardHeader><CardContent><form onSubmit={submit} className="grid gap-5"><Input label="Email" name="email" type="email" autoComplete="email" required /><Input label="Password" name="password" type="password" autoComplete="current-password" required />{error ? <p role="alert" className="rounded-xl bg-danger-bg p-3 text-sm text-danger">{error}</p> : null}<Button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button><p className="text-center text-sm text-muted">New to Lumora? <Link className="font-semibold text-accent" href="/register">Create an account</Link></p></form></CardContent></Card></main>;
}
