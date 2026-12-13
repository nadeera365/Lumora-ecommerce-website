"use client";

// This button ends a session through the server logout endpoint and returns to the storefront.
import { useState } from "react";
import { Button } from "@/components/ui";

// This component provides a consistent logout action for account and admin shells.
export function LogoutButton({ variant = "outline", className = "" }: { variant?: "outline" | "secondary"; className?: string }) {
  const [busy, setBusy] = useState(false);
  // This handler invokes the cookie-clearing endpoint without reading browser auth state.
  async function logout() {
    setBusy(true);
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (response.ok) window.location.assign("/");
    else { setBusy(false); window.location.assign("/admin/login"); }
  }
  return <Button type="button" variant={variant} className={className} disabled={busy} onClick={logout}>{busy ? "Logging out…" : "Log out"}</Button>;
}
