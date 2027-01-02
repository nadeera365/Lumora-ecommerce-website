// This file renders a responsive server-owned admin dashboard shell.
import Link from "next/link";
import type { ReactNode } from "react";
import {
  Boxes,
  LayoutDashboard,
  PackageCheck,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { LogoutButton } from "@/components/layout/LogoutButton";

export interface AdminShellProps {
  adminName: string;
  adminEmail: string;
  children: ReactNode;
}

const adminLinks = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/products", label: "Products", icon: Boxes },
  { href: "/admin/orders", label: "Orders", icon: PackageCheck },
  { href: "/admin/customers", label: "Customers", icon: UsersRound },
  { href: "/admin/audit-logs", label: "Audit Logs", icon: ShieldCheck },
] as const;

// This component combines an admin sidebar, topbar, and content region.
export function AdminShell({ adminName, adminEmail, children }: AdminShellProps) {
  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-40 flex w-16 flex-col border-r border-border bg-primary px-2 py-6 text-primary-foreground sm:w-20 md:w-64 md:px-4">
        <Link href="/admin" className="flex items-center gap-3 px-2 font-serif text-xl font-semibold">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-sm text-muted">L</span>
          <span className="hidden md:inline">Lumora Admin</span>
        </Link>
        <nav className="mt-10 grid gap-1" aria-label="Admin navigation">
          {/* This block renders responsive admin destinations with screen-reader labels. */}
          {adminLinks.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} title={label} aria-label={label} className="flex items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm text-primary-foreground/75 transition hover:bg-surface/10 hover:text-primary-foreground md:justify-start">
              <Icon size={18} aria-hidden="true" />
              <span className="hidden md:inline">{label}</span>
            </Link>
          ))}
        </nav>
        <div className="mt-auto">
          <LogoutButton variant="secondary" className="w-full justify-center md:justify-start" />
        </div>
      </aside>
      <div className="ml-16 min-h-screen sm:ml-20 md:ml-64">
        <header className="flex h-20 items-center justify-between border-b border-border bg-surface px-4 sm:px-6 md:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">Control center</p>
            <h1 className="mt-1 font-serif text-2xl font-semibold text-muted">Store management</h1>
          </div>
          <div className="text-right">
            <p className="text-sm font-semibold text-muted">{adminName}</p>
            <p className="text-xs text-muted">{adminEmail}</p>
          </div>
        </header>
        <main className="p-4 sm:p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}
