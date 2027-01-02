// This page displays the server-verified customer's safe profile, order history, and logout control.
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { AccountOrdersClient } from "@/components/orders/AccountOrdersClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { requireAuth } from "@/server/guards";

// This component loads customer identity directly from the protected server guard.
export default async function AccountPage() {
  const user = await requireAuth();
  if (user.role !== "CUSTOMER") redirect("/");

  return (
    <section className="mx-auto grid max-w-5xl gap-8 px-4 py-12 sm:px-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-accent">Your account</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold text-primary">Hello, {user.name}</h1>
      </div>

      {/* This card displays safe profile fields and session logout for the verified customer. */}
      <Card>
        <CardHeader>
          <CardTitle>Profile details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase text-muted">Name</p>
            <p className="mt-1 font-medium text-primary">{user.name}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted">Email</p>
            <p className="mt-1 font-medium text-primary">{user.email}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted">Phone</p>
            <p className="mt-1 font-medium text-primary">{user.phone || "Not added"}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted">City</p>
            <p className="mt-1 font-medium text-primary">{user.city || "Not added"}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs uppercase text-muted">Address</p>
            <p className="mt-1 font-medium text-primary">{user.address || "Not added"}</p>
          </div>
          <div className="sm:col-span-2">
            <LogoutButton />
          </div>
        </CardContent>
      </Card>

      {/* This section loads owner-scoped order history and order detail snapshots. */}
      <AccountOrdersClient />
    </section>
  );
}
