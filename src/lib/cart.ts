// This file manages minimal client-side cart identifiers without storing prices or auth data.
import type { ResolvedCart, ValidatedCartItem, CartItemStatus } from "@/server/cart";

export type { ResolvedCart, ValidatedCartItem, CartItemStatus };

// This interface stores only variant identifiers and requested whole-number quantities.
export interface StoredCartItem {
  variantId: string;
  quantity: number;
}

// This constant defines the non-auth storage key for minimal guest cart identifiers.
export const CART_STORAGE_KEY = "lumora_cart_items";

// This constant mirrors the server cap on distinct line items in a cart.
export const MAX_CART_ITEMS = 50;

// This constant mirrors the server cap on quantity per line item.
export const MAX_CART_QUANTITY = 99;

// This pattern matches safe non-empty variant identifiers.
const variantIdPattern = /^[a-zA-Z0-9_-]{1,64}$/;

// This helper returns a clean empty server-validated cart structure.
export function createEmptyCart(): ResolvedCart {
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

// This helper strips untrusted fields, deduplicates variantIds, and bounds quantities safely.
export function sanitizeStoredCart(raw: unknown): StoredCartItem[] {
  if (!Array.isArray(raw)) return [];
  const merged = new Map<string, number>();

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const candidate = entry as Record<string, unknown>;
    const variantId = typeof candidate.variantId === "string" ? candidate.variantId.trim() : "";
    const quantity = typeof candidate.quantity === "number" ? candidate.quantity : Number(candidate.quantity);
    if (!variantIdPattern.test(variantId) || !Number.isInteger(quantity) || quantity < 1) continue;

    // This block merges duplicate variant entries while respecting item and quantity limits.
    const existing = merged.get(variantId) ?? 0;
    if (existing === 0 && merged.size >= MAX_CART_ITEMS) break;
    merged.set(variantId, Math.min(MAX_CART_QUANTITY, existing + quantity));
  }

  return Array.from(merged.entries()).map(([variantId, quantity]) => ({ variantId, quantity }));
}

// This helper reads minimal cart identifiers from browser storage and recovers from corrupt JSON.
export function readStoredCart(): StoredCartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeStoredCart(JSON.parse(raw));
  } catch {
    // This branch clears unreadable storage so corrupt cart state never breaks the storefront.
    clearStoredCart();
    return [];
  }
}

// This helper persists only sanitized variantId and quantity pairs to browser storage.
export function writeStoredCart(items: StoredCartItem[]): void {
  if (typeof window === "undefined") return;
  try {
    const clean = sanitizeStoredCart(items);
    if (clean.length === 0) {
      window.localStorage.removeItem(CART_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    /* storage quota or private-mode failures degrade gracefully to in-memory state */
  }
}

// This helper removes all stored cart identifiers from browser storage.
export function clearStoredCart(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CART_STORAGE_KEY);
  } catch {
    /* storage removal errors are ignored safely */
  }
}

// This helper adds or increments a variant quantity within cart and quantity bounds.
export function addCartItem(items: StoredCartItem[], variantId: string, quantity = 1): StoredCartItem[] {
  const cleanId = variantId.trim();
  if (!variantIdPattern.test(cleanId) || !Number.isInteger(quantity) || quantity < 1) return items;

  const existingIndex = items.findIndex((item) => item.variantId === cleanId);
  if (existingIndex >= 0) {
    return items.map((item, index) =>
      index === existingIndex
        ? { variantId: item.variantId, quantity: Math.min(MAX_CART_QUANTITY, item.quantity + quantity) }
        : item,
    );
  }

  if (items.length >= MAX_CART_ITEMS) return items;
  return [...items, { variantId: cleanId, quantity: Math.min(MAX_CART_QUANTITY, quantity) }];
}

// This helper updates a variant quantity or removes the line when quantity is zero or less.
export function updateCartItemQuantity(
  items: StoredCartItem[],
  variantId: string,
  quantity: number,
  maxStock?: number,
): StoredCartItem[] {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return items.filter((item) => item.variantId !== variantId);
  }
  const upperBound = typeof maxStock === "number" && maxStock > 0
    ? Math.min(MAX_CART_QUANTITY, maxStock)
    : MAX_CART_QUANTITY;
  const bounded = Math.max(1, Math.min(upperBound, quantity));
  return items.map((item) => (item.variantId === variantId ? { variantId: item.variantId, quantity: bounded } : item));
}
