// This page displays the server-verified customer's safe profile and logout control.
import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { requireAuth } from "@/server/guards";

// This component loads customer data directly from the protected server guard.
export default async function AccountPage() {
  const user = await requireAuth();
  if (user.role !== "CUSTOMER") redirect("/");
  return <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6"><p className="text-xs font-bold uppercase tracking-widest text-accent">Your account</p><h1 className="mt-2 font-serif text-4xl font-semibold">Hello, {user.name}</h1><Card className="mt-8"><CardHeader><CardTitle>Profile details</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2"><div><p className="text-xs uppercase text-muted">Name</p><p className="mt-1 font-medium">{user.name}</p></div><div><p className="text-xs uppercase text-muted">Email</p><p className="mt-1 font-medium">{user.email}</p></div><div><p className="text-xs uppercase text-muted">Phone</p><p className="mt-1 font-medium">{user.phone || "Not added"}</p></div><div><p className="text-xs uppercase text-muted">City</p><p className="mt-1 font-medium">{user.city || "Not added"}</p></div><div className="sm:col-span-2"><p className="text-xs uppercase text-muted">Address</p><p className="mt-1 font-medium">{user.address || "Not added"}</p></div><div className="sm:col-span-2"><LogoutButton /></div></CardContent></Card></section>;
}
