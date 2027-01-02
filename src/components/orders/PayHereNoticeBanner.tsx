"use client";

// This file renders a reusable Theme 1 notice banner for PayHere Hosted Checkout return and cancel redirects.
import { AlertTriangle, Clock } from "lucide-react";
import { PillAction } from "@/components/common";
import { Badge, Card, CardContent } from "@/components/ui";
import { normalizeSafeOrderNo, type PayHereNoticeState } from "@/lib/order-ui";

// This interface defines the URL-derived PayHere notice state and optional order number.
export interface PayHereNoticeBannerProps {
  notice?: PayHereNoticeState;
  orderNo?: string;
}

// This component informs shoppers of return or cancel redirects without ever claiming payment is verified from URL params.
export function PayHereNoticeBanner({ notice, orderNo }: PayHereNoticeBannerProps) {
  if (!notice) return null;

  const safeOrderNo = normalizeSafeOrderNo(orderNo);
  const trackingHref = safeOrderNo ? `/tracking?orderNo=${encodeURIComponent(safeOrderNo)}` : "/tracking";

  // This branch renders an honest pending-confirmation notice when returning from PayHere Hosted Checkout.
  if (notice === "return") {
    return (
      <Card data-testid="payhere-return-notice" className="border-border bg-surface">
        <CardContent className="flex flex-wrap items-start justify-between gap-4 py-4">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-full border border-border bg-warning-bg text-warning">
              <Clock size={18} aria-hidden="true" />
            </div>
            <div role="status" className="grid gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="warning">Awaiting confirmation</Badge>
                {safeOrderNo ? (
                  <span className="font-mono text-xs font-semibold text-primary">{safeOrderNo}</span>
                ) : null}
              </div>
              <p className="text-sm font-medium text-primary">
                Payment submitted — awaiting server confirmation from PayHere. Check live order status below or in your
                Account.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PillAction href={trackingHref} variant="outline" size="sm">
              Track Order
            </PillAction>
            <PillAction href="/account" variant="outline" size="sm" showArrow={false}>
              My Account
            </PillAction>
          </div>
        </CardContent>
      </Card>
    );
  }

  // This branch renders a calm notice when the shopper cancels or leaves PayHere Hosted Checkout incomplete.
  return (
    <Card data-testid="payhere-cancel-notice" className="border-border bg-surface">
      <CardContent className="flex flex-wrap items-start justify-between gap-4 py-4">
        <div className="flex items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-full border border-border bg-warning-bg text-warning">
            <AlertTriangle size={18} aria-hidden="true" />
          </div>
          <div role="status" className="grid gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="warning">Payment cancelled</Badge>
              {safeOrderNo ? (
                <span className="font-mono text-xs font-semibold text-primary">{safeOrderNo}</span>
              ) : null}
            </div>
            <p className="text-sm font-medium text-primary">
              Your PayHere payment was cancelled or left incomplete. Check live order status in Order Tracking or your
              Account, or retry checkout if your bag still has items.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PillAction href={trackingHref} variant="outline" size="sm">
            Track Order
          </PillAction>
          <PillAction href="/account" variant="outline" size="sm" showArrow={false}>
            My Account
          </PillAction>
        </div>
      </CardContent>
    </Card>
  );
}
