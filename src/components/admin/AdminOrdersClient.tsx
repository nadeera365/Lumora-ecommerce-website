"use client";

// This file implements the admin orders management table, filter bar, detail modal, and status transition controls.
import { AlertTriangle, CheckCircle2, Eye, Package, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SectionHeading } from "@/components/common";
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Modal,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import { formatLkr } from "@/lib/currency";
import {
  ALLOWED_NEXT_ORDER_STATUSES,
  formatOrderDate,
  formatPaymentMethod,
  getOrderItemCount,
  getOrderStatusBadgeVariant,
  getPaymentStatusBadgeVariant,
  ORDER_STATUS_LIST,
  PAYMENT_STATUS_LIST,
  type ClientOrder,
  type OrderStatusValue,
  type PaymentStatusValue,
} from "@/lib/order-ui";

// This constant defines the default bounded page size for admin order listings.
const DEFAULT_PAGE_SIZE = 10;

// This constant defines the order status filter options matching GET /api/admin/orders.
const ORDER_STATUS_OPTIONS = ORDER_STATUS_LIST.map((status) => ({
  label: status,
  value: status,
}));

// This constant defines the payment status filter options matching GET /api/admin/orders.
const PAYMENT_STATUS_OPTIONS = PAYMENT_STATUS_LIST.map((status) => ({
  label: status,
  value: status,
}));

// This interface describes the paginated response shape returned by GET /api/admin/orders.
export interface AdminOrdersPageData {
  items: ClientOrder[];
  page: number;
  pageSize: number;
  total: number;
}

// This interface defines optional server-hydrated props for AdminOrdersClient.
export interface AdminOrdersClientProps {
  initialData?: AdminOrdersPageData;
  initialError?: string;
}

// This helper extracts a safe user-facing API error message without leaking internal database traces.
function getSafeApiError(body: unknown, fallback: string): string {
  if (!body || typeof body !== "object") return fallback;
  const errorObj = (body as { error?: { message?: unknown } }).error;
  const rawMessage = typeof errorObj?.message === "string" ? errorObj.message.trim() : "";
  if (!rawMessage) return fallback;
  const looksInternal = /prisma|econnrefused|sqlstate|select\s+.*\s+from|\n\s+at\s+/i.test(rawMessage);
  return looksInternal ? fallback : rawMessage;
}

// This helper builds the bounded query string supported by GET /api/admin/orders.
function buildAdminOrdersQuery(
  page: number,
  pageSize: number,
  statusFilter: string,
  paymentStatusFilter: string,
): string {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (statusFilter) params.set("status", statusFilter);
  if (paymentStatusFilter) params.set("paymentStatus", paymentStatusFilter);
  return params.toString();
}

// This component manages paginated admin order inspection and validated fulfillment status transitions.
export function AdminOrdersClient({ initialData, initialError }: AdminOrdersClientProps) {
  const pageSize = initialData?.pageSize ?? DEFAULT_PAGE_SIZE;
  const [orders, setOrders] = useState<ClientOrder[]>(initialData?.items ?? []);
  const [page, setPage] = useState<number>(initialData?.page ?? 1);
  const [total, setTotal] = useState<number>(initialData?.total ?? 0);
  const [loading, setLoading] = useState<boolean>(!initialData && !initialError);
  const [error, setError] = useState<string>(initialError ?? "");

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");

  const [selectedOrder, setSelectedOrder] = useState<ClientOrder | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string>("");

  const [draftStatus, setDraftStatus] = useState<OrderStatusValue>("PENDING");
  const [draftPaymentStatus, setDraftPaymentStatus] = useState<PaymentStatusValue>("UNPAID");
  const [confirmCancel, setConfirmCancel] = useState<boolean>(false);
  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false);
  const [updateError, setUpdateError] = useState<string>("");
  const [updateSuccess, setUpdateSuccess] = useState<string>("");

  // This ref avoids a redundant client fetch on initial mount when server-hydrated data is supplied.
  const initialQueryKeyRef = useRef<string | null>(
    initialData || initialError ? `${initialData?.page ?? 1}|${pageSize}||` : null,
  );
  // This ref discards out-of-order list responses when filters change rapidly.
  const listRequestSeqRef = useRef<number>(0);
  // This ref discards out-of-order single-order detail responses when switching modals quickly.
  const detailRequestSeqRef = useRef<number>(0);

  // This callback fetches one bounded page of orders from GET /api/admin/orders.
  const loadOrders = useCallback(
    async (targetPage: number, nextStatus: string, nextPaymentStatus: string) => {
      const requestSeq = ++listRequestSeqRef.current;
      setLoading(true);
      setError("");

      try {
        const query = buildAdminOrdersQuery(targetPage, pageSize, nextStatus, nextPaymentStatus);
        const response = await fetch(`/api/admin/orders?${query}`, { method: "GET" });
        const body = await response.json().catch(() => null);

        if (requestSeq !== listRequestSeqRef.current) return;
        if (!response.ok || !body?.success || !body?.data) {
          throw new Error(getSafeApiError(body, "Unable to load admin orders."));
        }

        const data = body.data as AdminOrdersPageData;
        setOrders(data.items);
        setTotal(data.total);
      } catch (caught) {
        if (requestSeq !== listRequestSeqRef.current) return;
        setOrders([]);
        setError(caught instanceof Error ? caught.message : "Unable to load admin orders.");
      } finally {
        if (requestSeq === listRequestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [pageSize],
  );

  // This effect reloads admin orders whenever pagination or server-backed filters change.
  useEffect(() => {
    const queryKey = `${page}|${pageSize}|${statusFilter}|${paymentStatusFilter}`;
    if (initialQueryKeyRef.current === queryKey) {
      return;
    }
    initialQueryKeyRef.current = null;
    void loadOrders(page, statusFilter, paymentStatusFilter);
  }, [loadOrders, page, pageSize, statusFilter, paymentStatusFilter]);

  // This memo applies quick client-side text narrowing to the currently loaded bounded page.
  const visibleOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return orders;
    return orders.filter((order) => {
      return (
        order.orderNo.toLowerCase().includes(term) ||
        order.customerName.toLowerCase().includes(term) ||
        order.email.toLowerCase().includes(term) ||
        order.city.toLowerCase().includes(term)
      );
    });
  }, [orders, search]);

  // This handler resets pagination to page 1 when the order status filter changes.
  const handleStatusFilterChange = (nextValue: string) => {
    initialQueryKeyRef.current = null;
    setStatusFilter(nextValue);
    setPage(1);
  };

  // This handler resets pagination to page 1 when the payment status filter changes.
  const handlePaymentFilterChange = (nextValue: string) => {
    initialQueryKeyRef.current = null;
    setPaymentStatusFilter(nextValue);
    setPage(1);
  };

  // This handler clears all active filters and reloads the first page of orders.
  const handleClearFilters = () => {
    initialQueryKeyRef.current = null;
    setStatusFilter("");
    setPaymentStatusFilter("");
    setSearch("");
    setPage(1);
  };

  // This handler retries or refreshes the current page from the admin orders API.
  const handleRefresh = () => {
    initialQueryKeyRef.current = null;
    void loadOrders(page, statusFilter, paymentStatusFilter);
  };

  // This handler opens the detail modal and fetches authoritative snapshots from GET /api/admin/orders/[id].
  const openOrderDetail = async (order: ClientOrder) => {
    const requestSeq = ++detailRequestSeqRef.current;
    setSelectedOrder(order);
    setDraftStatus(order.status);
    setDraftPaymentStatus(order.paymentStatus);
    setConfirmCancel(false);
    setDetailError("");
    setUpdateError("");
    setUpdateSuccess("");
    setDetailLoading(true);

    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: "GET",
      });
      const body = await response.json().catch(() => null);

      if (requestSeq !== detailRequestSeqRef.current) return;
      if (!response.ok || !body?.success || !body?.data) {
        setDetailError(getSafeApiError(body, "Unable to load full order details."));
        return;
      }

      const freshOrder = body.data as ClientOrder;
      setSelectedOrder(freshOrder);
      setDraftStatus(freshOrder.status);
      setDraftPaymentStatus(freshOrder.paymentStatus);
      // This update syncs the table row with the freshest server order snapshot.
      setOrders((prev) => prev.map((row) => (row.id === freshOrder.id ? freshOrder : row)));
    } catch {
      if (requestSeq !== detailRequestSeqRef.current) return;
      setDetailError("Unable to load full order details.");
    } finally {
      if (requestSeq === detailRequestSeqRef.current) {
        setDetailLoading(false);
      }
    }
  };

  // This handler closes the order detail modal and resets transient confirmation state.
  const closeOrderDetail = () => {
    detailRequestSeqRef.current += 1;
    setSelectedOrder(null);
    setConfirmCancel(false);
    setDetailError("");
    setUpdateError("");
    setUpdateSuccess("");
  };

  // This helper submits the validated order status transition to PUT /api/admin/orders/[id]/status.
  const submitStatusUpdate = async () => {
    if (!selectedOrder) return;

    const allowedNext = ALLOWED_NEXT_ORDER_STATUSES[selectedOrder.status];
    const isSameStatus = draftStatus === selectedOrder.status;
    if (!isSameStatus && !allowedNext.includes(draftStatus)) {
      setUpdateError(`Cannot transition order from ${selectedOrder.status} to ${draftStatus}.`);
      return;
    }

    setUpdatingStatus(true);
    setUpdateError("");
    setUpdateSuccess("");

    try {
      // This payload sends only schema-approved status fields and omits totals or customer fields.
      const payload: { status: OrderStatusValue; paymentStatus?: PaymentStatusValue } = {
        status: draftStatus,
        ...(draftPaymentStatus !== selectedOrder.paymentStatus
          ? { paymentStatus: draftPaymentStatus }
          : {}),
      };

      const response = await fetch(`/api/admin/orders/${encodeURIComponent(selectedOrder.id)}/status`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => null);

      if (!response.ok || !body?.success || !body?.data) {
        setUpdateError(getSafeApiError(body, "Unable to update order status."));
        return;
      }

      const updatedOrder = body.data as ClientOrder;
      setSelectedOrder(updatedOrder);
      setDraftStatus(updatedOrder.status);
      setDraftPaymentStatus(updatedOrder.paymentStatus);
      setConfirmCancel(false);
      // This update replaces the modified order row in place for immediate feedback.
      setOrders((prev) => prev.map((row) => (row.id === updatedOrder.id ? updatedOrder : row)));
      setUpdateSuccess(`Order ${updatedOrder.orderNo} updated to ${updatedOrder.status}.`);
    } catch {
      setUpdateError("Unable to update order status. Please try again.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  // This handler guards cancellation transitions behind an explicit confirmation step before calling the API.
  const handleStatusSubmitClick = () => {
    if (!selectedOrder) return;
    setUpdateError("");
    setUpdateSuccess("");

    if (draftStatus === "CANCELLED" && selectedOrder.status !== "CANCELLED") {
      setConfirmCancel(true);
      return;
    }

    void submitStatusUpdate();
  };

  const hasActiveFilters = Boolean(statusFilter || paymentStatusFilter || search.trim());
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  // This derived state calculates allowed transitions and whether a status/payment change is pending.
  const allowedNextStatuses = selectedOrder ? ALLOWED_NEXT_ORDER_STATUSES[selectedOrder.status] : [];
  const isTerminalStatus = selectedOrder ? allowedNextStatuses.length === 0 : false;
  const hasPendingChange = selectedOrder
    ? draftStatus !== selectedOrder.status || draftPaymentStatus !== selectedOrder.paymentStatus
    : false;

  return (
    <section aria-label="Admin orders management" className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading
          eyebrow="Fulfillment management"
          title="Orders"
          subtitle="Inspect customer orders, verify immutable garment snapshots, and advance fulfillment statuses safely."
          className="flex-1"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={loading}
          leadingIcon={<RefreshCw size={14} aria-hidden="true" />}
          onClick={handleRefresh}
        >
          Refresh
        </Button>
      </div>

      {/* This filter bar exposes status and payment filters backed by GET /api/admin/orders plus page search. */}
      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-end">
          <Input
            label="Search current page"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Order no, customer, email, or city"
          />
          <Select
            label="Order status"
            value={statusFilter}
            onChange={(event) => handleStatusFilterChange(event.target.value)}
            placeholder="All statuses"
            options={ORDER_STATUS_OPTIONS}
          />
          <Select
            label="Payment status"
            value={paymentStatusFilter}
            onChange={(event) => handlePaymentFilterChange(event.target.value)}
            placeholder="All payments"
            options={PAYMENT_STATUS_OPTIONS}
          />
          {hasActiveFilters ? (
            <Button variant="outline" size="md" onClick={handleClearFilters}>
              Clear filters
            </Button>
          ) : null}
        </CardContent>
      </Card>

      {/* This region renders loading, retryable error, empty, or responsive paginated order rows. */}
      {loading ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p role="status" className="text-sm text-muted">
              Loading orders...
            </p>
          </CardContent>
        </Card>
      ) : error ? (
        <Card>
          <CardContent className="grid justify-items-center gap-4 py-10 text-center">
            <p
              role="alert"
              className="rounded-xl border border-border bg-danger-bg px-4 py-3 text-sm text-danger"
            >
              {error}
            </p>
            <Button variant="outline" onClick={handleRefresh}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : visibleOrders.length === 0 ? (
        <EmptyState
          icon={<Package size={22} aria-hidden="true" />}
          title={hasActiveFilters ? "No matching orders" : "No orders yet"}
          description={
            hasActiveFilters
              ? "No customer orders match the selected filters. Adjust or clear your filters to view more orders."
              : "Customer orders will appear here as soon as shoppers complete checkout."
          }
          action={
            hasActiveFilters ? (
              <Button variant="outline" onClick={handleClearFilters}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4">
          <Card className="overflow-hidden">
            <Table aria-label="Customer orders">
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleOrders.map((order) => {
                  const itemCount = getOrderItemCount(order.items);
                  return (
                    <TableRow key={order.id} data-testid={`admin-order-row-${order.orderNo}`}>
                      <TableCell>
                        <div className="min-w-44">
                          <p className="font-mono text-xs font-semibold text-primary">{order.orderNo}</p>
                          <p className="mt-1 text-xs text-muted">{formatOrderDate(order.createdAt)}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="min-w-40">
                          <p className="font-semibold text-primary">{order.customerName}</p>
                          <p className="text-xs text-muted">{order.email}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="grid justify-items-start gap-1">
                          <Badge>{formatPaymentMethod(order.paymentMethod)}</Badge>
                          <Badge variant={getPaymentStatusBadgeVariant(order.paymentStatus)}>
                            {order.paymentStatus}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getOrderStatusBadgeVariant(order.status)}>{order.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <span className="whitespace-nowrap font-medium text-primary">
                          {itemCount} {itemCount === 1 ? "item" : "items"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="whitespace-nowrap font-semibold text-primary">
                          {formatLkr(order.totalLkr)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="outline"
                          leadingIcon={<Eye size={14} aria-hidden="true" />}
                          aria-label={`Manage order ${order.orderNo}`}
                          onClick={() => void openOrderDetail(order)}
                        >
                          Manage
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>

          {/* This navigation bar provides bounded Prev/Next pagination and server total counts. */}
          <nav
            aria-label="Admin orders pagination"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-5 py-3"
          >
            <p className="text-xs text-muted">
              Showing {visibleOrders.length} of {total} {total === 1 ? "order" : "orders"}
            </p>
            <div className="flex items-center gap-3">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Prev
              </Button>
              <span className="text-xs font-semibold text-primary">
                Page {page} of {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              >
                Next
              </Button>
            </div>
          </nav>
        </div>
      )}

      {/* This modal inspects full server order details and applies validated status transitions. */}
      <Modal
        open={Boolean(selectedOrder)}
        onClose={closeOrderDetail}
        title={selectedOrder ? `Order ${selectedOrder.orderNo}` : "Order details"}
        description={selectedOrder ? `Placed on ${formatOrderDate(selectedOrder.createdAt)}` : undefined}
        footer={
          <Button variant="outline" size="sm" onClick={closeOrderDetail}>
            Close
          </Button>
        }
      >
        {selectedOrder ? (
          <div className="grid max-h-[70vh] gap-4 overflow-y-auto pr-1 text-sm">
            {detailLoading ? (
              <p role="status" className="text-xs text-muted">
                Loading latest order details...
              </p>
            ) : null}
            {detailError ? (
              <p
                role="alert"
                className="rounded-xl border border-border bg-danger-bg px-3 py-2 text-xs text-danger"
              >
                {detailError}
              </p>
            ) : null}

            {/* This row displays current fulfillment and payment status badges. */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={getOrderStatusBadgeVariant(selectedOrder.status)}>
                {selectedOrder.status}
              </Badge>
              <Badge>{formatPaymentMethod(selectedOrder.paymentMethod)}</Badge>
              <Badge variant={getPaymentStatusBadgeVariant(selectedOrder.paymentStatus)}>
                {selectedOrder.paymentStatus}
              </Badge>
            </div>

            {/* This block shows customer contact and shipping destination details. */}
            <div className="rounded-xl border border-border bg-background p-3.5 text-xs text-muted">
              <p className="font-semibold uppercase tracking-[0.12em] text-primary">
                Customer &amp; Shipping
              </p>
              <p className="mt-1.5 font-semibold text-primary">{selectedOrder.customerName}</p>
              <p>{selectedOrder.email}</p>
              <p>{selectedOrder.phone}</p>
              <p>
                {selectedOrder.address}, {selectedOrder.city}
              </p>
            </div>

            {/* This block renders immutable garment line-item snapshots captured at checkout. */}
            <div className="grid gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                Order Items ({getOrderItemCount(selectedOrder.items)})
              </p>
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

            {/* This summary shows whole-LKR subtotal, zero shipping, and authoritative order total. */}
            <div className="grid gap-1.5 border-t border-border pt-3 text-xs">
              <div className="flex items-center justify-between text-muted">
                <span>Subtotal</span>
                <span>{formatLkr(selectedOrder.subtotalLkr)}</span>
              </div>
              <div className="flex items-center justify-between text-muted">
                <span>Shipping</span>
                <span>Free ({formatLkr(selectedOrder.shippingLkr)})</span>
              </div>
              <div className="flex items-center justify-between pt-1 text-sm font-semibold text-primary">
                <span>Order Total</span>
                <span>{formatLkr(selectedOrder.totalLkr)}</span>
              </div>
            </div>

            {/* This control panel enforces the allowed fulfillment transition graph and cancel confirmation. */}
            <div className="grid gap-3 rounded-xl border border-border bg-background p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                Fulfillment Transition
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <label htmlFor="admin-order-status-select" className="text-sm font-semibold text-muted">
                    Update order status
                  </label>
                  <select
                    id="admin-order-status-select"
                    value={draftStatus}
                    disabled={updatingStatus || isTerminalStatus}
                    onChange={(event) => {
                      setDraftStatus(event.target.value as OrderStatusValue);
                      setConfirmCancel(false);
                      setUpdateError("");
                      setUpdateSuccess("");
                    }}
                    className="h-11 w-full rounded-xl border border-border bg-surface px-4 text-sm text-muted outline-none transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {ORDER_STATUS_LIST.map((statusOption) => {
                      const isCurrent = statusOption === selectedOrder.status;
                      const isAllowed = isCurrent || allowedNextStatuses.includes(statusOption);
                      return (
                        <option key={statusOption} value={statusOption} disabled={!isAllowed}>
                          {isCurrent ? `${statusOption} (Current)` : statusOption}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <Select
                  label="Update payment status"
                  value={draftPaymentStatus}
                  disabled={updatingStatus || selectedOrder.status === "CANCELLED"}
                  onChange={(event) => {
                    setDraftPaymentStatus(event.target.value as PaymentStatusValue);
                    setUpdateError("");
                    setUpdateSuccess("");
                  }}
                  options={PAYMENT_STATUS_OPTIONS}
                />
              </div>

              {isTerminalStatus ? (
                <p className="text-xs text-muted">
                  This order is in a final status ({selectedOrder.status}) and cannot transition further.
                </p>
              ) : (
                <p className="text-xs text-muted">
                  Allowed next statuses: {allowedNextStatuses.join(", ")}.
                </p>
              )}

              {/* This inline confirmation box prevents accidental irreversible order cancellations. */}
              {confirmCancel ? (
                <div
                  role="region"
                  aria-label="Confirm order cancellation"
                  className="grid gap-3 rounded-xl border border-border bg-warning-bg p-3 text-xs text-warning"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <p>
                      Cancel order <strong>{selectedOrder.orderNo}</strong>? Cancelled orders cannot be
                      reopened.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={updatingStatus}
                      onClick={() => setConfirmCancel(false)}
                    >
                      Keep Order
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      isLoading={updatingStatus}
                      onClick={() => void submitStatusUpdate()}
                    >
                      Confirm Cancellation
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!hasPendingChange || updatingStatus}
                    isLoading={updatingStatus}
                    onClick={handleStatusSubmitClick}
                  >
                    Update Status
                  </Button>
                </div>
              )}

              {updateSuccess ? (
                <p
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-border bg-success-bg px-3 py-2 text-xs font-medium text-success"
                >
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>{updateSuccess}</span>
                </p>
              ) : null}

              {updateError ? (
                <p
                  role="alert"
                  className="rounded-xl border border-border bg-danger-bg px-3 py-2 text-xs text-danger"
                >
                  {updateError}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
