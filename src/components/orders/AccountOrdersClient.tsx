"use client";

// This file displays an authenticated customer's paginated order history and detail modal via owner-scoped APIs.
import Link from "next/link";
import { Eye, Package, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PillAction } from "@/components/common";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Modal } from "@/components/ui";
import { formatLkr } from "@/lib/currency";
import {
  formatOrderDate,
  formatPaymentMethod,
  getOrderStatusBadgeVariant,
  getPaymentStatusBadgeVariant,
  type ClientOrder,
} from "@/lib/order-ui";

// This interface matches the paginated payload returned by GET /api/orders/my.
interface MyOrdersResponse {
  items: ClientOrder[];
  page: number;
  pageSize: number;
  total: number;
}

// This component loads owner-scoped orders from GET /api/orders/my and inspects single orders via GET /api/orders/[id].
export function AccountOrdersClient() {
  const [orders, setOrders] = useState<ClientOrder[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<ClientOrder | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const pageSize = 10;

  // This callback fetches one page of orders belonging exclusively to the signed-in customer.
  const loadOrders = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/my?page=${targetPage}&pageSize=${pageSize}`, {
        method: "GET",
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success || !body?.data) {
        throw new Error(body?.error?.message ?? "Unable to load your orders.");
      }
      const data = body.data as MyOrdersResponse;
      setOrders(data.items);
      setTotal(data.total);
    } catch (caught) {
      setOrders([]);
      setError(caught instanceof Error ? caught.message : "Unable to load your orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  // This effect loads the requested order history page whenever pagination changes.
  useEffect(() => {
    void loadOrders(page);
  }, [loadOrders, page]);

  // This handler opens the detail modal and fetches authoritative owner-scoped snapshots from GET /api/orders/[id].
  const openOrderDetail = async (order: ClientOrder) => {
    setSelectedOrder(order);
    setDetailError("");
    setDetailLoading(true);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.id)}`, { method: "GET" });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success || !body?.data) {
        setDetailError(body?.error?.message ?? "Unable to load latest order details.");
        return;
      }
      setSelectedOrder(body.data as ClientOrder);
    } catch {
      setDetailError("Unable to load latest order details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section aria-label="Order history" className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">Orders</p>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-primary">Your order history</h2>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={loading}
          leadingIcon={<RefreshCw size={14} aria-hidden="true" />}
          onClick={() => void loadOrders(page)}
        >
          Refresh
        </Button>
      </div>

      {loading ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p role="status" className="text-sm text-muted">Loading your orders...</p>
          </CardContent>
        </Card>
      ) : error ? (
        <Card>
          <CardContent className="grid justify-items-center gap-4 py-10 text-center">
            <p role="alert" className="rounded-xl border border-border bg-danger-bg px-4 py-3 text-sm text-danger">
              {error}
            </p>
            <Button variant="outline" onClick={() => void loadOrders(page)}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<Package size={22} aria-hidden="true" />}
          title="No orders yet"
          description="You have not placed any Lumora orders yet. Browse our clothing collection to get started."
          action={
            <PillAction href="/shop" variant="solid" size="md">
              Shop Clothing
            </PillAction>
          }
        />
      ) : (
        <div className="grid gap-4">
          {orders.map((order) => (
            <Card key={order.id} data-testid={`account-order-${order.orderNo}`}>
              <CardHeader className="flex flex-wrap items-start justify-between gap-3 pb-4">
                <div>
                  <CardTitle className="font-mono text-lg">{order.orderNo}</CardTitle>
                  <p className="mt-1 text-xs text-muted">Placed on {formatOrderDate(order.createdAt)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={getOrderStatusBadgeVariant(order.status)}>{order.status}</Badge>
                  <Badge>{formatPaymentMethod(order.paymentMethod)}</Badge>
                  <Badge variant={getPaymentStatusBadgeVariant(order.paymentStatus)}>{order.paymentStatus}</Badge>
                </div>
              </CardHeader>

              <CardContent className="grid gap-4 pt-0">
                <ul className="grid gap-2 text-sm text-muted">
                  {order.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5"
                    >
                      <span>
                        <strong className="font-semibold text-primary">{item.name}</strong> · Size {item.size} ×{" "}
                        {item.quantity}
                      </span>
                      <span className="font-semibold text-primary">{formatLkr(item.lineTotalLkr)}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.12em] text-muted">Order Total</p>
                    <p className="text-base font-semibold text-primary">{formatLkr(order.totalLkr)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/tracking?orderNo=${encodeURIComponent(order.orderNo)}`}
                      className="inline-flex h-9 items-center justify-center rounded-full border border-border bg-background px-4 text-xs font-semibold text-primary transition hover:border-accent"
                    >
                      Track
                    </Link>
                    <Button
                      size="sm"
                      variant="outline"
                      leadingIcon={<Eye size={14} aria-hidden="true" />}
                      onClick={() => void openOrderDetail(order)}
                    >
                      View Details
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

          {total > pageSize ? (
            <nav aria-label="Order history pages" className="flex items-center justify-center gap-4 pt-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="text-xs font-medium text-muted">
                Page {page} of {totalPages}
              </span>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </nav>
          ) : null}
        </div>
      )}

      {/* This modal displays full server-scoped order details and shipping snapshots. */}
      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Order ${selectedOrder.orderNo}` : "Order details"}
        description={selectedOrder ? `Placed on ${formatOrderDate(selectedOrder.createdAt)}` : undefined}
        footer={
          <Button variant="outline" size="sm" onClick={() => setSelectedOrder(null)}>
            Close
          </Button>
        }
      >
        {selectedOrder ? (
          <div className="grid gap-4 text-sm">
            {detailLoading ? (
              <p role="status" className="text-xs text-muted">Refreshing order details...</p>
            ) : null}
            {detailError ? (
              <p role="alert" className="rounded-xl border border-border bg-danger-bg px-3 py-2 text-xs text-danger">
                {detailError}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Badge variant={getOrderStatusBadgeVariant(selectedOrder.status)}>{selectedOrder.status}</Badge>
              <Badge>{formatPaymentMethod(selectedOrder.paymentMethod)}</Badge>
              <Badge variant={getPaymentStatusBadgeVariant(selectedOrder.paymentStatus)}>
                {selectedOrder.paymentStatus}
              </Badge>
            </div>

            <div className="rounded-xl border border-border bg-background p-3.5 text-xs text-muted">
              <p className="font-semibold uppercase tracking-[0.12em] text-primary">Delivery Address</p>
              <p className="mt-1.5 text-primary">{selectedOrder.customerName}</p>
              <p>{selectedOrder.phone}</p>
              <p>
                {selectedOrder.address}, {selectedOrder.city}
              </p>
            </div>

            <div className="grid gap-2">
              {selectedOrder.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2"
                >
                  <div>
                    <p className="font-semibold text-primary">{item.name}</p>
                    <p className="text-xs text-muted">
                      Size {item.size} · Qty {item.quantity} × {formatLkr(item.priceLkr)}
                    </p>
                  </div>
                  <p className="font-semibold text-primary">{formatLkr(item.lineTotalLkr)}</p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-border pt-3 font-semibold text-primary">
              <span>Total (Free shipping)</span>
              <span>{formatLkr(selectedOrder.totalLkr)}</span>
            </div>
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
