// This file resolves and validates shopping cart items strictly against PostgreSQL inventory.
import type { Category, Gender, Size } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CartItemInput } from "@/server/validations/cart";

// This union describes the server-determined availability state of a cart item.
export type CartItemStatus = "OK" | "MISSING" | "INACTIVE" | "OUT_OF_STOCK" | "INSUFFICIENT_STOCK";

// This interface describes one server-resolved cart line item with whole-LKR totals.
export interface ValidatedCartItem {
  variantId: string;
  productId: string | null;
  slug: string | null;
  name: string | null;
  category: Category | null;
  gender: Gender | null;
  image: string | null;
  size: Size | null;
  sku: string | null;
  unitPriceLkr: number;
  requestedQuantity: number;
  quantity: number;
  availableStock: number;
  lineTotalLkr: number;
  status: CartItemStatus;
  isValid: boolean;
  issue: string | null;
}

// This interface describes the authoritative server-computed cart summary.
export interface ResolvedCart {
  items: ValidatedCartItem[];
  itemCount: number;
  subtotalLkr: number;
  shippingLkr: 0;
  totalLkr: number;
  isValid: boolean;
  hasIssues: boolean;
}

// This function returns an empty authoritative cart summary with zero shipping.
export function emptyResolvedCart(): ResolvedCart {
  return {
    items: [],
    itemCount: 0,
    subtotalLkr: 0,
    shippingLkr: 0,
    totalLkr: 0,
    isValid: true,
    hasIssues: false,
  };
}

// This function fetches requested variants from PostgreSQL and computes whole-LKR totals server-side.
export async function resolveCartItems(items: CartItemInput[]): Promise<ResolvedCart> {
  if (items.length === 0) return emptyResolvedCart();

  // This query loads only storefront-safe product and variant fields for requested variant IDs.
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: items.map((item) => item.variantId) } },
    select: {
      id: true,
      size: true,
      sku: true,
      priceLkr: true,
      stock: true,
      isActive: true,
      product: {
        select: {
          id: true,
          slug: true,
          name: true,
          category: true,
          gender: true,
          image: true,
          images: true,
          priceLkr: true,
          isActive: true,
        },
      },
    },
  });

  const variantById = new Map(variants.map((variant) => [variant.id, variant]));

  // This loop evaluates stock, active status, and whole-LKR line totals for each requested item.
  const resolvedItems: ValidatedCartItem[] = items.map((requested) => {
    const variant = variantById.get(requested.variantId);
    if (!variant) {
      return {
        variantId: requested.variantId,
        productId: null,
        slug: null,
        name: null,
        category: null,
        gender: null,
        image: null,
        size: null,
        sku: null,
        unitPriceLkr: 0,
        requestedQuantity: requested.quantity,
        quantity: 0,
        availableStock: 0,
        lineTotalLkr: 0,
        status: "MISSING",
        isValid: false,
        issue: "This item is no longer available.",
      };
    }

    // This guard hides archived or inactive products and variants from checkout and totals.
    if (!variant.isActive || !variant.product.isActive) {
      return {
        variantId: requested.variantId,
        productId: null,
        slug: null,
        name: null,
        category: null,
        gender: null,
        image: null,
        size: null,
        sku: null,
        unitPriceLkr: 0,
        requestedQuantity: requested.quantity,
        quantity: 0,
        availableStock: 0,
        lineTotalLkr: 0,
        status: "INACTIVE",
        isValid: false,
        issue: "This item is no longer available.",
      };
    }

    // This calculation derives whole-LKR pricing strictly from database records.
    const unitPriceLkr = typeof variant.product.priceLkr === "number" ? variant.product.priceLkr : variant.priceLkr;
    const primaryImage = variant.product.images?.[0] ?? variant.product.image;
    const availableStock = Math.max(0, variant.stock);

    if (availableStock === 0) {
      return {
        variantId: variant.id,
        productId: variant.product.id,
        slug: variant.product.slug,
        name: variant.product.name,
        category: variant.product.category,
        gender: variant.product.gender,
        image: primaryImage,
        size: variant.size,
        sku: variant.sku,
        unitPriceLkr,
        requestedQuantity: requested.quantity,
        quantity: 0,
        availableStock: 0,
        lineTotalLkr: 0,
        status: "OUT_OF_STOCK",
        isValid: false,
        issue: "This size is currently out of stock.",
      };
    }

    const clampedQuantity = Math.min(requested.quantity, availableStock);
    const hasInsufficientStock = requested.quantity > availableStock;

    return {
      variantId: variant.id,
      productId: variant.product.id,
      slug: variant.product.slug,
      name: variant.product.name,
      category: variant.product.category,
      gender: variant.product.gender,
      image: primaryImage,
      size: variant.size,
      sku: variant.sku,
      unitPriceLkr,
      requestedQuantity: requested.quantity,
      quantity: clampedQuantity,
      availableStock,
      lineTotalLkr: unitPriceLkr * clampedQuantity,
      status: hasInsufficientStock ? "INSUFFICIENT_STOCK" : "OK",
      isValid: !hasInsufficientStock,
      issue: hasInsufficientStock ? `Only ${availableStock} left in stock.` : null,
    };
  });

  // This block aggregates whole-LKR cart totals with zero shipping fee.
  const itemCount = resolvedItems.reduce((sum, entry) => sum + entry.quantity, 0);
  const subtotalLkr = resolvedItems.reduce((sum, entry) => sum + entry.lineTotalLkr, 0);
  const isValid = resolvedItems.every((entry) => entry.isValid);

  return {
    items: resolvedItems,
    itemCount,
    subtotalLkr,
    shippingLkr: 0,
    totalLkr: subtotalLkr,
    isValid,
    hasIssues: !isValid,
  };
}

// This function loads an authenticated user's persisted CartItem records and resolves them.
export async function resolveUserDatabaseCart(userId: string): Promise<ResolvedCart> {
  // This query reads only the owning customer's cart items in creation order.
  const rows = await prisma.cartItem.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { variantId: true, quantity: true },
  });
  return resolveCartItems(rows);
}
