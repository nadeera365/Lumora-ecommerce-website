// This server layout enforces current database authentication before account content renders.
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Header, Footer } from "@/components/layout";
import { requireAuth, UnauthorizedError } from "@/server/guards";

// This layout protects customer pages with the backend session guard.
export default async function AccountLayout({ children }: { children: ReactNode }) {
  try {
    const user = await requireAuth();
    if (user.role !== "CUSTOMER") redirect("/");
  } catch (error) {
    if (error instanceof UnauthorizedError) redirect("/login");
    throw error;
  }
  return <><Header isAuthenticated /><main className="min-h-[60vh] bg-background">{children}</main><Footer /></>;
}
