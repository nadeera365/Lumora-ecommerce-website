// This file centralizes shared client-side order display types, badge variants, and date formatting.
import type { BadgeVariant } from "@/components/ui";

// This union lists the fulfillment statuses returned by Module 4A order endpoints.
export type OrderStatusValue = "PENDING" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED";

// This union lists the server-owned payment methods supported by Lumora.
export type PaymentMethodValue = "COD" | "PAYHERE";

// This union lists the server-owned payment statuses returned by Module 4A order endpoints.
export type PaymentStatusValue = "UNPAID" | "PAID" | "FAILED";

// This interface describes one immutable order line item snapshot returned by order APIs.
export interface ClientOrderItem {
  id: string;
  productId: string;
  variantId: string;
  name: string;
  size: string;
  priceLkr: number;
  quantity: number;
  lineTotalLkr: number;
}

// This interface describes a serialized order returned by POST /api/orders, GET /api/orders/my, and GET /api/orders/[id].
export interface ClientOrder {
  id: string;
  orderNo: string;
  userId: string | null;
  customerName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  subtotalLkr: number;
  shippingLkr: number;
  totalLkr: number;
  status: OrderStatusValue;
  paymentMethod: PaymentMethodValue;
  paymentStatus: PaymentStatusValue;
  createdAt: string;
  updatedAt: string;
  items: ClientOrderItem[];
}

// This interface describes the privacy-safe public response returned by GET /api/orders/track/[orderNo].
export interface PublicOrderTracking {
  orderNo: string;
  status: OrderStatusValue;
  paymentStatus: PaymentStatusValue;
  createdAt: string;
  totalLkr?: number;
  items?: ClientOrderItem[];
}

// This constant defines the ordered fulfillment milestones displayed in the tracking timeline.
export const ORDER_TIMELINE_STEPS: ReadonlyArray<{ status: OrderStatusValue; label: string; description: string }> = [
  { status: "PENDING", label: "Order Placed", description: "We have received your Lumora order." },
  { status: "PROCESSING", label: "Preparing", description: "Your garments are being checked and packed." },
  { status: "SHIPPED", label: "Shipped", description: "Your parcel is on its way for islandwide delivery." },
  { status: "DELIVERED", label: "Delivered", description: "Your order has arrived." },
];

// This constant lists all supported fulfillment statuses for admin filters and transition controls.
export const ORDER_STATUS_LIST: readonly OrderStatusValue[] = [
  "PENDING",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
];

// This constant lists all supported payment statuses for admin filters and controls.
export const PAYMENT_STATUS_LIST: readonly PaymentStatusValue[] = [
  "UNPAID",
  "PAID",
  "FAILED",
];

// This map mirrors ALLOWED_ORDER_STATUS_TRANSITIONS in src/server/orders.ts for client-side status controls.
export const ALLOWED_NEXT_ORDER_STATUSES: Record<OrderStatusValue, readonly OrderStatusValue[]> = {
  PENDING: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

// This helper sums immutable line item quantities to compute total garment units in an order.
export function getOrderItemCount(items: ReadonlyArray<Pick<ClientOrderItem, "quantity">>): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

// This helper maps an order fulfillment status to a semantic Theme 1 Badge variant.
export function getOrderStatusBadgeVariant(status: OrderStatusValue): BadgeVariant {
  switch (status) {
    case "DELIVERED":
      return "success";
    case "SHIPPED":
    case "PROCESSING":
      return "accent";
    case "CANCELLED":
      return "danger";
    case "PENDING":
    default:
      return "warning";
  }
}

// This helper maps a server-owned payment status to a semantic Theme 1 Badge variant.
export function getPaymentStatusBadgeVariant(status: PaymentStatusValue): BadgeVariant {
  switch (status) {
    case "PAID":
      return "success";
    case "FAILED":
      return "danger";
    case "UNPAID":
    default:
      return "warning";
  }
}

// This helper formats a payment method enum into a clean customer-facing label.
export function formatPaymentMethod(method: PaymentMethodValue): string {
  return method === "COD" ? "Cash on Delivery (COD)" : "PayHere";
}

// This helper formats an ISO order timestamp into a readable locale date string.
export function formatOrderDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-LK", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed);
}
