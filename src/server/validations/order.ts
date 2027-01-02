// This file defines strict Zod schemas for checkout orders, pagination, and admin status transitions.
import { z } from "zod";
import { cartItemInputSchema, MAX_CART_LINE_ITEMS } from "@/server/validations/cart";

// This constant lists the only payment methods permitted by Lumora architecture.
export const PAYMENT_METHODS = ["COD", "PAYHERE"] as const;

// This constant lists the supported order fulfillment lifecycle statuses.
export const ORDER_STATUSES = ["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;

// This constant lists the server-owned payment status enum values.
export const PAYMENT_STATUSES = ["UNPAID", "PAID", "FAILED"] as const;

// This constant caps the maximum page size for customer and admin order listings.
export const MAX_ORDER_PAGE_SIZE = 50;

// This schema validates non-empty CUID/alphanumeric order IDs from route segments.
export const orderIdSchema = z
  .string()
  .trim()
  .min(1, "Order identifier is required.")
  .max(64, "Order identifier is too long.")
  .regex(/^[a-zA-Z0-9_-]+$/, "Order identifier format is invalid.");

// This schema validates public order tracking numbers (e.g. LUM-20261229-AB12CD34).
export const orderNoSchema = z
  .string()
  .trim()
  .min(4, "Order number is required.")
  .max(40, "Order number is too long.")
  .regex(/^[A-Z0-9-]+$/i, "Order number format is invalid.")
  .transform((value) => value.toUpperCase());

// This schema validates customer shipping contact details without allowing extra fields.
export const orderCustomerSchema = z
  .object({
    name: z.string().trim().min(2, "Customer name must be at least 2 characters.").max(120, "Customer name is too long."),
    email: z.string().trim().email("A valid email address is required.").max(160, "Email is too long.").transform((value) => value.toLowerCase()),
    phone: z.string().trim().min(7, "A valid phone number is required.").max(30, "Phone number is too long."),
    address: z.string().trim().min(5, "Delivery address must be at least 5 characters.").max(300, "Delivery address is too long."),
    city: z.string().trim().min(2, "City is required.").max(100, "City name is too long."),
  })
  .strict();

// This schema strictly validates order creation and rejects client-supplied pricing, status, or userId.
export const createOrderSchema = z
  .object({
    items: z
      .array(cartItemInputSchema)
      .min(1, "Order must contain at least one item.")
      .max(MAX_CART_LINE_ITEMS, `Order cannot contain more than ${MAX_CART_LINE_ITEMS} items.`)
      .superRefine((items, context) => {
        // This loop rejects duplicate variant IDs so atomic stock decrements remain unambiguous.
        const seen = new Set<string>();
        items.forEach((item, index) => {
          if (seen.has(item.variantId)) {
            context.addIssue({
              code: z.ZodIssueCode.custom,
              path: [index, "variantId"],
              message: "Duplicate variantId entries are not allowed.",
            });
          }
          seen.add(item.variantId);
        });
      }),
    customer: orderCustomerSchema,
    paymentMethod: z.enum(PAYMENT_METHODS),
  })
  .strict();

// This schema strictly validates admin order status updates and rejects tampered totals or user fields.
export const adminUpdateOrderStatusSchema = z
  .object({
    status: z.enum(ORDER_STATUSES),
    paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  })
  .strict();

// This helper parses and clamps a numeric query parameter into a safe integer range.
function parseBoundedInt(raw: string | null, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

// This helper parses bounded pagination query params for customer order lists.
export function parseCustomerOrdersQuery(searchParams: URLSearchParams): { page: number; pageSize: number } {
  const page = parseBoundedInt(searchParams.get("page"), 1, 1, 1000);
  const rawLimit = searchParams.get("pageSize") ?? searchParams.get("limit");
  const pageSize = parseBoundedInt(rawLimit, 10, 1, MAX_ORDER_PAGE_SIZE);
  return { page, pageSize };
}

// This helper parses bounded pagination and optional enum filters for admin order lists.
export function parseAdminOrdersQuery(searchParams: URLSearchParams): {
  page: number;
  pageSize: number;
  status?: (typeof ORDER_STATUSES)[number];
  paymentStatus?: (typeof PAYMENT_STATUSES)[number];
} {
  const { page, pageSize } = parseCustomerOrdersQuery(searchParams);
  const rawStatus = searchParams.get("status")?.trim().toUpperCase();
  const rawPaymentStatus = searchParams.get("paymentStatus")?.trim().toUpperCase();

  const statusParsed = rawStatus ? z.enum(ORDER_STATUSES).safeParse(rawStatus) : null;
  const paymentParsed = rawPaymentStatus ? z.enum(PAYMENT_STATUSES).safeParse(rawPaymentStatus) : null;

  return {
    page,
    pageSize,
    ...(statusParsed?.success ? { status: statusParsed.data } : {}),
    ...(paymentParsed?.success ? { paymentStatus: paymentParsed.data } : {}),
  };
}

// This helper formats a concise safe validation message without leaking internal schema details.
export function describeOrderZodError(prefix: string, error: z.ZodError): string {
  const issue = error.issues[0];
  return issue ? `${prefix}: ${issue.path.join(".") || "payload"} - ${issue.message}` : prefix;
}

// This type captures a validated customer order creation payload.
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

// This type captures a validated admin order status mutation payload.
export type AdminUpdateOrderStatusInput = z.infer<typeof adminUpdateOrderStatusSchema>;
