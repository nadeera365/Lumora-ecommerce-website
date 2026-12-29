// This page is the guarded landing point for the upcoming admin dashboard module.
import { Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui";

// This component presents a minimal dashboard placeholder inside AdminShell.
export default function AdminDashboardPage() {
  return <section><p className="text-xs font-bold uppercase tracking-widest text-accent">Overview</p><h2 className="mt-2 font-serif text-3xl font-semibold">Dashboard</h2><Card className="mt-6"><CardHeader><CardTitle>Store overview</CardTitle></CardHeader><CardContent><EmptyState title="Dashboard insights arrive in Module 5" description="Sales, order, customer, and product summaries will appear here." /></CardContent></Card></section>;
}
