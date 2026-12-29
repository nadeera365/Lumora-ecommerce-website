// This file renders the protected admin product management screen.
import { AdminProductsClient } from "@/components/admin/AdminProductsClient";

export const dynamic = "force-dynamic";

// This page relies on the parent admin layout's requireAdmin guard.
export default function AdminProductsPage() {
  return <AdminProductsClient />;
}
