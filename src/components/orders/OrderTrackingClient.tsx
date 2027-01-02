"use client";

// This file renders the public privacy-safe order tracking search, timeline, and status summary.
import Link from "next/link";
import { CheckCircle2, Clock, Package, Search, Truck, XCircle } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { PayHereNoticeBanner } from "@/components/orders/PayHereNoticeBanner";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from "@/components/ui";
import { formatLkr } from "@/lib/currency";
import {
  formatOrderDate,
  getOrderStatusBadgeVariant,
  getPaymentStatusBadgeVariant,
  ORDER_TIMELINE_STEPS,
  type OrderStatusValue,
  type PayHereNoticeState,
  type PublicOrderTracking,
} from "@/lib/order-ui";

// This pattern mirrors the server orderNoSchema validation rule.
const ORDER_NO_PATTERN = /^[A-Z0-9-]{4,40}$/i;

// This map assigns an icon to each step in the fulfillment progress timeline.
const stepIconMap: Record<OrderStatusValue, typeof Clock> = {
  PENDING: Clock,
  PROCESSING: Package,
  SHIPPED: Truck,
  DELIVERED: CheckCircle2,
  CANCELLED: XCircle,
};

// This helper computes the active milestone index for non-cancelled orders.
function getTimelineIndex(status: OrderStatusValue): number {
  return ORDER_TIMELINE_STEPS.findIndex((step) => step.status === status);
}

// This component queries GET /api/orders/track/[orderNo] and renders non-PII fulfillment progress.
export function OrderTrackingClient({
  initialOrderNo = "",
  paymentNotice,
}: {
  initialOrderNo?: string;
  paymentNotice?: PayHereNoticeState;
}) {
  const [orderNoInput, setOrderNoInput] = useState(initialOrderNo);
  const [tracking, setTracking] = useState<PublicOrderTracking | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // This callback fetches privacy-safe fulfillment status for one validated order number.
  const lookupOrder = useCallback(async (rawOrderNo: string) => {
    const normalized = rawOrderNo.trim().toUpperCase();
    if (!ORDER_NO_PATTERN.test(normalized)) {
      setTracking(null);
      setError("Please enter a valid Lumora order number (e.g. LUM-20261229-AB12CD34).");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/track/${encodeURIComponent(normalized)}`, {
        method: "GET",
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success || !body?.data) {
        setTracking(null);
        setError(body?.error?.message ?? "Order was not found. Please check your order number and try again.");
        return;
      }
      setTracking(body.data as PublicOrderTracking);
    } catch {
      setTracking(null);
      setError("Unable to track your order right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  // This effect automatically runs a lookup when /tracking is opened with an ?orderNo= query parameter.
  useEffect(() => {
    if (!initialOrderNo.trim()) return;
    void lookupOrder(initialOrderNo);
  }, [initialOrderNo, lookupOrder]);

  // This handler submits the tracking form without mutating server state.
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void lookupOrder(orderNoInput);
  };

  const activeStepIndex = tracking ? getTimelineIndex(tracking.status) : -1;

  return (
    <div className="grid gap-6">
      <PayHereNoticeBanner notice={paymentNotice} orderNo={initialOrderNo} />

      {/* This card captures the public order number used to query fulfillment status. */}
      <Card>
        <CardHeader>
          <CardTitle>Find your order</CardTitle>
          <p className="mt-1 text-sm text-muted">
            Enter your Lumora order number to check live fulfillment and payment status.
          </p>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <Input
              label="Order number"
              name="orderNo"
              value={orderNoInput}
              onChange={(event) => {
                setOrderNoInput(event.target.value);
                if (error) setError("");
              }}
              placeholder="LUM-20261229-AB12CD34"
              required
            />
            <Button
              type="submit"
              size="md"
              isLoading={loading}
              leadingIcon={<Search size={15} aria-hidden="true" />}
              className="h-11"
            >
              Track Order
            </Button>
          </form>

          {error ? (
            <p role="alert" className="mt-4 rounded-xl border border-border bg-danger-bg px-4 py-3 text-sm text-danger">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {/* This card renders the privacy-safe status badges, milestone timeline, and optional item snapshots. */}
      {tracking ? (
        <Card data-testid="tracking-result">
          <CardHeader className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">Order status</p>
              <CardTitle className="mt-1 font-mono text-2xl">{tracking.orderNo}</CardTitle>
              <p className="mt-1 text-xs text-muted">Placed on {formatOrderDate(tracking.createdAt)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={getOrderStatusBadgeVariant(tracking.status)}>{tracking.status}</Badge>
              <Badge variant={getPaymentStatusBadgeVariant(tracking.paymentStatus)}>
                Payment: {tracking.paymentStatus}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="grid gap-6">
            {tracking.status === "CANCELLED" ? (
              <div
                role="status"
                className="flex items-start gap-3 rounded-xl border border-border bg-danger-bg px-4 py-3.5 text-sm text-danger"
              >
                <XCircle size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">This order was cancelled.</p>
                  <p className="mt-0.5 text-xs">
                    If you placed this order while signed in, you can review full details in your account.
                  </p>
                </div>
              </div>
            ) : (
              <ol aria-label="Order progress" className="grid gap-3 sm:grid-cols-4">
                {ORDER_TIMELINE_STEPS.map((step, index) => {
                  const Icon = stepIconMap[step.status];
                  const isCompleted = activeStepIndex >= index;
                  const isCurrent = activeStepIndex === index;
                  return (
                    <li
                      key={step.status}
                      aria-current={isCurrent ? "step" : undefined}
                      className={`rounded-xl border p-4 transition ${
                        isCurrent
                          ? "border-primary bg-background"
                          : isCompleted
                            ? "border-border bg-surface"
                            : "border-border/70 bg-surface/60 opacity-65"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`grid size-7 place-items-center rounded-full border ${
                            isCompleted
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted"
                          }`}
                        >
                          <Icon size={14} aria-hidden="true" />
                        </span>
                        <span className="text-xs font-bold uppercase tracking-[0.12em] text-primary">
                          {step.label}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-muted">{step.description}</p>
                    </li>
                  );
                })}
              </ol>
            )}

            {/* This optional snapshot block displays whole-LKR totals/items when present on the tracking payload. */}
            {typeof tracking.totalLkr === "number" || (tracking.items && tracking.items.length > 0) ? (
              <div className="grid gap-3 rounded-xl border border-border bg-background p-4">
                {tracking.items && tracking.items.length > 0 ? (
                  <div className="grid gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-muted">Items</h3>
                    {tracking.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-primary">
                          {item.name} (Size {item.size}) × {item.quantity}
                        </span>
                        <span className="font-semibold text-primary">{formatLkr(item.lineTotalLkr)}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
                {typeof tracking.totalLkr === "number" ? (
                  <div className="flex items-center justify-between border-t border-border pt-2.5 text-sm font-semibold text-primary">
                    <span>Order Total</span>
                    <span>{formatLkr(tracking.totalLkr)}</span>
                  </div>
                ) : null}
              </div>
            ) : null}

            <p className="text-xs leading-5 text-muted">
              For your privacy, public order tracking displays only fulfillment and payment status without personal
              contact or delivery addresses. Signed-in shoppers can view full item snapshots in{" "}
              <Link href="/account" className="font-semibold text-accent underline">
                My Account
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
