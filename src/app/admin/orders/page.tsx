// This server page enforces administrator access and loads the initial bounded page of orders.
import { redirect } from "next/navigation";
import { AdminOrdersClient } from "@/components/admin/AdminOrdersClient";
import type { ClientOrder } from "@/lib/order-ui";
import { ForbiddenError, requireAdmin, UnauthorizedError } from "@/server/guards";
import { listAdminOrders, type SerializedOrder } from "@/server/orders";

export const dynamic = "force-dynamic";

// This helper converts server order Date fields into ISO strings for safe client serialization.
function toClientOrder(order: SerializedOrder): ClientOrder {
  return {
    ...order,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

// This page verifies active 2FA-enabled admin access and hydrates the initial admin orders table.
export default async function AdminOrdersPage() {
  // This guard enforces backend admin authorization strictly on the server before querying orders.
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof UnauthorizedError || error instanceof ForbiddenError) {
      redirect("/admin/login");
    }
    throw error;
  }

  // This block loads the first bounded page of orders using explicit Prisma field selection.
  try {
    const initialPage = await listAdminOrders({ page: 1, pageSize: 10 });
    return (
      <AdminOrdersClient
        initialData={{
          items: initialPage.items.map(toClientOrder),
          page: initialPage.page,
          pageSize: initialPage.pageSize,
          total: initialPage.total,
        }}
      />
    );
  } catch {
    // This fallback lets the client surface a safe retryable error state without leaking DB traces.
    return <AdminOrdersClient initialError="Unable to load admin orders. Please try again." />;
  }
}
