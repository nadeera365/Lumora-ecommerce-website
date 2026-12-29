"use client";

// This page handles password login, first-time TOTP enrollment, and admin verification.
import { useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from "@/components/ui";

// This component advances through the server-controlled administrator 2FA steps.
export default function AdminLoginPage() {
  const router = useRouter();
  const [stage, setStage] = useState<"credentials" | "setup" | "verify">("credentials");
  const [enrollment, setEnrollment] = useState<{ qrDataUrl: string; manualKey: string } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // This handler verifies password credentials and either starts enrollment or requests a code.
  async function passwordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const enteredEmail = String(form.get("email")); const enteredPassword = String(form.get("password"));
    setEmail(enteredEmail); setPassword(enteredPassword);
    const response = await fetch("/api/auth/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: enteredEmail, password: enteredPassword }) });
    const result = await response.json();
    if (response.ok && result.data?.requires2faSetup) { setEnrollment({ qrDataUrl: result.data.qrDataUrl, manualKey: result.data.manualKey }); setStage("setup"); }
    else if (response.ok && result.data?.requires2fa) setStage("verify");
    else if (response.ok) router.push("/admin");
    else setError(result.error?.message ?? "Unable to authenticate administrator.");
    setBusy(false);
  }
  // This handler confirms enrollment or submits the second-factor login code.
  async function codeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const code = String(new FormData(event.currentTarget).get("totpCode"));
    const response = stage === "setup"
      ? await fetch("/api/auth/admin/2fa/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ totpCode: code }) })
      : await fetch("/api/auth/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, totpCode: code }) });
    const result = await response.json();
    if (response.ok && (stage === "setup" || result.data?.role === "ADMIN")) router.push("/admin");
    else setError(result.error?.message ?? "The authenticator code was not accepted.");
    setBusy(false);
  }
  return <main className="grid min-h-screen place-items-center bg-background p-4"><Card className="w-full max-w-md"><CardHeader><CardTitle>Administrator sign in</CardTitle><p className="mt-2 text-sm text-muted">Secure access to the Lumora control center.</p></CardHeader><CardContent>{stage === "credentials" || stage === "verify" ? <form onSubmit={stage === "credentials" ? passwordSubmit : codeSubmit} className="grid gap-5"><Input label="Admin email" name="email" type="email" autoComplete="username" required value={stage === "verify" ? email : undefined} onChange={(event) => setEmail(event.target.value)} /><Input label="Password" name="password" type="password" autoComplete="current-password" required value={stage === "verify" ? password : undefined} onChange={(event) => setPassword(event.target.value)} />{stage === "verify" ? <Input label="6-digit authenticator code" name="totpCode" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required /> : null}{error ? <p role="alert" className="rounded-xl bg-danger-bg p-3 text-sm text-danger">{error}</p> : null}<Button type="submit" disabled={busy}>{busy ? "Verifying…" : stage === "verify" ? "Verify and sign in" : "Continue"}</Button></form> : <form onSubmit={codeSubmit} className="grid gap-5"><p className="text-sm text-muted">Scan this QR code in your authenticator app, then enter its six-digit code.</p>{enrollment ? <><Image src={enrollment.qrDataUrl} alt="Authenticator enrollment QR code" width={192} height={192} unoptimized className="mx-auto size-48 rounded-xl border border-border" /><p className="break-all rounded-xl bg-background p-3 text-center font-mono text-sm">{enrollment.manualKey}</p></> : null}<Input label="6-digit authenticator code" name="totpCode" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required />{error ? <p role="alert" className="rounded-xl bg-danger-bg p-3 text-sm text-danger">{error}</p> : null}<Button type="submit" disabled={busy}>{busy ? "Confirming…" : "Enable 2FA and sign in"}</Button></form>}</CardContent></Card></main>;
}
