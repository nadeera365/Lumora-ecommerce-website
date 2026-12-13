// This server layout requires a currently active administrator with completed TOTP setup.
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/layout/AdminShell";
import { ForbiddenError, requireAdmin, UnauthorizedError } from "@/server/guards";

// This layout blocks admin rendering unless the backend guard approves the account.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  try {
    const admin = await requireAdmin();
    return <AdminShell adminName={admin.name} adminEmail={admin.email}>{children}</AdminShell>;
  } catch (error) {
    if (error instanceof UnauthorizedError || error instanceof ForbiddenError) redirect("/admin/login");
    throw error;
  }
}
