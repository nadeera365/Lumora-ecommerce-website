// This file implements atomic transactional order creation, stock decrement, and status transitions.
import { randomBytes } from "node:crypto";
import type { OrderStatus, PaymentMethod, PaymentStatus, Prisma, Size } from "@prisma/client";
import { formatPayHereAmount } from "@/lib/payhere";
import { prisma } from "@/lib/prisma";
import { writeAdminAuditLog } from "@/server/audit";
import type { AdminUpdateOrderStatusInput, CreateOrderInput } from "@/server/validations/order";
import type { PayHereNotifyInput } from "@/server/validations/payhere";

// This error class maps domain order failures cleanly to HTTP status codes and safe messages.
export class OrderServiceError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "OrderServiceError";
    this.code = code;
    this.status = status;
  }
}

// This interface describes one immutable order line snapshot returned by order APIs.
export interface SerializedOrderItem {
  id: string;
  productId: string;
  variantId: string;
  name: string;
  size: Size;
  priceLkr: number;
  quantity: number;
  lineTotalLkr: number;
}

// This interface describes a safe order summary/detail payload with whole-LKR totals and zero shipping.
export interface SerializedOrder {
  id: string;
  orderNo: string;
  userId: string | null;
  customerName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  subtotalLkr: number;
  shippingLkr: 0;
  totalLkr: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  createdAt: Date;
  updatedAt: Date;
  items: SerializedOrderItem[];
}

// This map defines the only legal fulfillment status transitions allowed for administrators.
export const ALLOWED_ORDER_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

// This explicit Prisma select prevents accidental leakage of internal user or credential relations.
export const ORDER_DETAIL_SELECT = {
  id: true,
  orderNo: true,
  userId: true,
  customerName: true,
  email: true,
  phone: true,
  address: true,
  city: true,
  totalLkr: true,
  status: true,
  paymentMethod: true,
  paymentStatus: true,
  createdAt: true,
  updatedAt: true,
  items: {
    select: {
      id: true,
      productId: true,
      variantId: true,
      name: true,
      size: true,
      priceLkr: true,
      quantity: true,
    },
  },
} satisfies Prisma.OrderSelect;

// This type matches the exact shape returned by ORDER_DETAIL_SELECT.
type SelectedOrderRecord = Prisma.OrderGetPayload<{ select: typeof ORDER_DETAIL_SELECT }>;

// This helper formats a selected Prisma order record with whole-LKR line totals and free shipping.
function serializeOrder(order: SelectedOrderRecord): SerializedOrder {
  return {
    id: order.id,
    orderNo: order.orderNo,
    userId: order.userId,
    customerName: order.customerName,
    email: order.email,
    phone: order.phone,
    address: order.address,
    city: order.city,
    subtotalLkr: order.totalLkr,
    shippingLkr: 0,
    totalLkr: order.totalLkr,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      name: item.name,
      size: item.size,
      priceLkr: item.priceLkr,
      quantity: item.quantity,
      lineTotalLkr: item.priceLkr * item.quantity,
    })),
  };
}

// This helper generates a collision-resistant public Lumora order tracking number.
export function generateOrderNo(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = randomBytes(4).toString("hex").toUpperCase();
  return `LUM-${datePart}-${randomPart}`;
}

// This function creates an order, decrements variant stock atomically, and clears matching user cart rows.
export async function createAtomicOrder(
  input: CreateOrderInput,
  authenticatedUserId: string,
): Promise<SerializedOrder> {
  // This guard enforces authenticated ownership at the service boundary for every new order.
  const normalizedUserId = authenticatedUserId.trim();
  if (!normalizedUserId) {
    throw new OrderServiceError("UNAUTHORIZED", "Sign in required to place an order.", 401);
  }

  const variantIds = input.items.map((item) => item.variantId);

  return prisma.$transaction(async (tx) => {
    // This query loads only active status, pricing, and snapshot fields for requested variants.
    const variants = await tx.productVariant.findMany({
      where: { id: { in: variantIds } },
      select: {
        id: true,
        productId: true,
        size: true,
        sku: true,
        priceLkr: true,
        stock: true,
        isActive: true,
        product: {
          select: {
            id: true,
            name: true,
            priceLkr: true,
            isActive: true,
          },
        },
      },
    });

    const variantById = new Map(variants.map((variant) => [variant.id, variant]));
    const snapshots: Array<{
      productId: string;
      variantId: string;
      name: string;
      size: Size;
      priceLkr: number;
      quantity: number;
    }> = [];
    let totalLkr = 0;

    // This loop validates availability, performs atomic conditional stock decrements, and computes server totals.
    for (const requested of input.items) {
      const variant = variantById.get(requested.variantId);
      if (!variant || !variant.isActive || !variant.product.isActive) {
        throw new OrderServiceError("NOT_FOUND", "One or more selected product sizes are no longer available.", 404);
      }

      const unitPriceLkr = typeof variant.product.priceLkr === "number" ? variant.product.priceLkr : variant.priceLkr;
      if (!Number.isInteger(unitPriceLkr) || unitPriceLkr <= 0) {
        throw new OrderServiceError("CONFLICT", "Product pricing is unavailable.", 409);
      }

      // This conditional update prevents concurrent overselling and forces a full transaction rollback on conflict.
      const decremented = await tx.productVariant.updateMany({
        where: {
          id: variant.id,
          isActive: true,
          stock: { gte: requested.quantity },
        },
        data: {
          stock: { decrement: requested.quantity },
        },
      });

      if (decremented.count !== 1) {
        throw new OrderServiceError(
          "CONFLICT",
          `Insufficient stock for ${variant.product.name} (Size ${variant.size}).`,
          409,
        );
      }

      totalLkr += unitPriceLkr * requested.quantity;
      snapshots.push({
        productId: variant.product.id,
        variantId: variant.id,
        name: variant.product.name,
        size: variant.size,
        priceLkr: unitPriceLkr,
        quantity: requested.quantity,
      });
    }

    // This insert persists the order and immutable item snapshots with server-owned status and totals.
    const created = await tx.order.create({
      data: {
        orderNo: generateOrderNo(),
        userId: normalizedUserId,
        customerName: input.customer.name,
        email: input.customer.email,
        phone: input.customer.phone,
        address: input.customer.address,
        city: input.customer.city,
        totalLkr,
        status: "PENDING",
        paymentMethod: input.paymentMethod,
        paymentStatus: "UNPAID",
        items: {
          create: snapshots,
        },
      },
      select: ORDER_DETAIL_SELECT,
    });

    // This cleanup removes purchased variants from the authenticated customer's persisted cart atomically.
    await tx.cartItem.deleteMany({
      where: {
        userId: normalizedUserId,
        variantId: { in: variantIds },
      },
    });

    return serializeOrder(created);
  });
}

// This function returns a paginated list of orders belonging exclusively to one authenticated user.
export async function listCustomerOrders(
  userId: string,
  page: number,
  pageSize: number,
): Promise<{ items: SerializedOrder[]; page: number; pageSize: number; total: number }> {
  const skip = (page - 1) * pageSize;

  // This transaction-free read fetches only the owning customer's orders and total count.
  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
      select: ORDER_DETAIL_SELECT,
    }),
    prisma.order.count({ where: { userId } }),
  ]);

  return {
    items: rows.map(serializeOrder),
    page,
    pageSize,
    total,
  };
}

// This function fetches one order scoped strictly to its owner unless the caller is an active admin.
export async function getScopedOrderById(
  orderId: string,
  requester: { id: string; role: "CUSTOMER" | "ADMIN" },
): Promise<SerializedOrder | null> {
  // This query prevents IDOR by constraining customer reads to userId === requester.id.
  const where: Prisma.OrderWhereInput = requester.role === "ADMIN"
    ? { id: orderId }
    : { id: orderId, userId: requester.id };

  const order = await prisma.order.findFirst({
    where,
    select: ORDER_DETAIL_SELECT,
  });

  return order ? serializeOrder(order) : null;
}

// This function returns only privacy-safe fulfillment fields for public order tracking.
export async function getPublicOrderTracking(orderNo: string): Promise<{
  orderNo: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: Date;
} | null> {
  // This select intentionally omits customer name, email, phone, address, and payment identifiers.
  return prisma.order.findUnique({
    where: { orderNo },
    select: {
      orderNo: true,
      status: true,
      paymentStatus: true,
      createdAt: true,
    },
  });
}

// This function returns paginated orders for administrators with optional status filters.
export async function listAdminOrders(filters: {
  page: number;
  pageSize: number;
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
}): Promise<{ items: SerializedOrder[]; page: number; pageSize: number; total: number }> {
  const skip = (filters.page - 1) * filters.pageSize;
  const where: Prisma.OrderWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.paymentStatus ? { paymentStatus: filters.paymentStatus } : {}),
  };

  // This query reads bounded admin order pages using explicit field selection.
  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: filters.pageSize,
      select: ORDER_DETAIL_SELECT,
    }),
    prisma.order.count({ where }),
  ]);

  return {
    items: rows.map(serializeOrder),
    page: filters.page,
    pageSize: filters.pageSize,
    total,
  };
}

// This function validates an order status transition, updates the order, and records a privacy-safe audit log atomically.
export async function updateAdminOrderStatus(
  orderId: string,
  input: AdminUpdateOrderStatusInput,
  adminId: string,
): Promise<SerializedOrder> {
  return prisma.$transaction(async (tx) => {
    // This query reads the current order status snapshot before applying any transition.
    const existing = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNo: true,
        status: true,
        paymentStatus: true,
      },
    });

    if (!existing) {
      throw new OrderServiceError("NOT_FOUND", "Order was not found.", 404);
    }

    const allowedNext = ALLOWED_ORDER_STATUS_TRANSITIONS[existing.status];
    const isSameStatus = existing.status === input.status;
    if (!isSameStatus && !allowedNext.includes(input.status)) {
      throw new OrderServiceError(
        "CONFLICT",
        `Cannot transition order from ${existing.status} to ${input.status}.`,
        409,
      );
    }

    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        status: input.status,
        ...(input.paymentStatus ? { paymentStatus: input.paymentStatus } : {}),
      },
      select: ORDER_DETAIL_SELECT,
    });

    // This audit record writes sanitized before and after status snapshots into dedicated columns atomically.
    await writeAdminAuditLog(
      {
        adminId,
        action: "ORDER_STATUS_UPDATED",
        entityType: "Order",
        entityId: updated.id,
        before: {
          orderNo: existing.orderNo,
          status: existing.status,
          paymentStatus: existing.paymentStatus,
        },
        after: {
          orderNo: updated.orderNo,
          status: updated.status,
          paymentStatus: updated.paymentStatus,
        },
      },
      tx,
    );

    return serializeOrder(updated);
  });
}

// This interface summarizes the idempotent outcome of processing one verified PayHere webhook event.
export interface PayHereNotificationResult {
  orderNo: string;
  outcome: "PAID" | "CANCELLED_AND_RESTOCKED" | "CHARGEDBACK" | "PENDING" | "ALREADY_PROCESSED";
}

// This function applies verified PayHere webhook transitions atomically and idempotently inside a transaction.
export async function processPayHereNotification(
  notification: PayHereNotifyInput,
): Promise<PayHereNotificationResult> {
  return prisma.$transaction(async (tx) => {
    // This query loads only order verification and variant restock fields by public orderNo.
    const order = await tx.order.findUnique({
      where: { orderNo: notification.order_id },
      select: {
        id: true,
        orderNo: true,
        totalLkr: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        items: {
          select: {
            variantId: true,
            quantity: true,
          },
        },
      },
    });

    if (!order) {
      throw new OrderServiceError("NOT_FOUND", "Order was not found.", 404);
    }

    if (order.paymentMethod !== "PAYHERE") {
      throw new OrderServiceError("VALIDATION_ERROR", "Order is not configured for PayHere payment.", 400);
    }

    // This check rejects tampered webhook amounts that do not match the server-computed whole-LKR total.
    const expectedAmount = formatPayHereAmount(order.totalLkr);
    if (notification.payhere_amount !== expectedAmount) {
      throw new OrderServiceError("VALIDATION_ERROR", "Payment amount mismatch.", 400);
    }

    // This branch transitions an unpaid pending order to PAID and PROCESSING once on PayHere status 2.
    if (notification.status_code === "2") {
      const updated = await tx.order.updateMany({
        where: {
          id: order.id,
          paymentMethod: "PAYHERE",
          paymentStatus: "UNPAID",
          status: "PENDING",
        },
        data: {
          paymentStatus: "PAID",
          status: "PROCESSING",
        },
      });

      return {
        orderNo: order.orderNo,
        outcome: updated.count === 1 ? "PAID" : "ALREADY_PROCESSED",
      };
    }

    // This branch cancels an unpaid pending order and restores variant stock once on canceled (-1) or failed (-2).
    if (notification.status_code === "-1" || notification.status_code === "-2") {
      const updated = await tx.order.updateMany({
        where: {
          id: order.id,
          paymentMethod: "PAYHERE",
          paymentStatus: "UNPAID",
          status: "PENDING",
        },
        data: {
          paymentStatus: "FAILED",
          status: "CANCELLED",
        },
      });

      if (updated.count === 1) {
        // This loop restores each purchased variant's stock atomically inside the same transaction.
        for (const item of order.items) {
          await tx.productVariant.updateMany({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } },
          });
        }
        return { orderNo: order.orderNo, outcome: "CANCELLED_AND_RESTOCKED" };
      }

      return { orderNo: order.orderNo, outcome: "ALREADY_PROCESSED" };
    }

    // This branch records chargebacks (-3) as FAILED without auto-restocking because items may already be shipped or delivered.
    if (notification.status_code === "-3") {
      const updated = await tx.order.updateMany({
        where: {
          id: order.id,
          paymentMethod: "PAYHERE",
          paymentStatus: { not: "FAILED" },
        },
        data: {
          paymentStatus: "FAILED",
        },
      });

      return {
        orderNo: order.orderNo,
        outcome: updated.count === 1 ? "CHARGEDBACK" : "ALREADY_PROCESSED",
      };
    }

    // This branch leaves pending notifications (status 0) unchanged and acknowledges them cleanly.
    return { orderNo: order.orderNo, outcome: "PENDING" };
  });
}
