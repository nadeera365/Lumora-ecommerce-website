"use client";

// This file provides client cart state synchronized with the authoritative server validation API.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  addCartItem,
  clearStoredCart,
  createEmptyCart,
  readStoredCart,
  sanitizeStoredCart,
  updateCartItemQuantity,
  writeStoredCart,
  type ResolvedCart,
  type StoredCartItem,
} from "@/lib/cart";

// This interface defines the cart state and actions exposed to storefront components.
export interface CartContextValue {
  storedItems: StoredCartItem[];
  cart: ResolvedCart;
  itemCount: number;
  loading: boolean;
  error: string | null;
  addItem: (variantId: string, quantity?: number) => Promise<ResolvedCart | null>;
  updateQuantity: (variantId: string, quantity: number) => Promise<ResolvedCart | null>;
  removeItem: (variantId: string) => Promise<ResolvedCart | null>;
  clearCart: () => void;
  validateCart: (overrideItems?: StoredCartItem[]) => Promise<ResolvedCart | null>;
}

// This context holds the shared storefront cart state and server-validated totals.
const CartContext = createContext<CartContextValue | null>(null);

// This provider stores minimal variant identifiers and resolves all prices/stock via /api/cart/validate.
export function CartProvider({ children }: { children: ReactNode }) {
  const [storedItems, setStoredItems] = useState<StoredCartItem[]>([]);
  const [cart, setCart] = useState<ResolvedCart>(() => createEmptyCart());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const itemsRef = useRef<StoredCartItem[]>([]);

  // This helper keeps the ref, React state, and browser storage synchronized.
  const commitItems = useCallback((nextItems: StoredCartItem[]) => {
    const clean = sanitizeStoredCart(nextItems);
    itemsRef.current = clean;
    setStoredItems(clean);
    writeStoredCart(clean);
    return clean;
  }, []);

  // This callback sends only variantId and quantity pairs to the authoritative server validator.
  const validateCart = useCallback(async (overrideItems?: StoredCartItem[]): Promise<ResolvedCart | null> => {
    const targetItems = sanitizeStoredCart(overrideItems ?? itemsRef.current);
    if (targetItems.length === 0) {
      const empty = createEmptyCart();
      setCart(empty);
      setError(null);
      return empty;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/cart/validate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: targetItems }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success) {
        throw new Error(body?.error?.message ?? "Unable to validate cart.");
      }
      const resolved = body.data as ResolvedCart;
      setCart(resolved);
      return resolved;
    } catch (validationError) {
      setError(validationError instanceof Error && !(validationError instanceof TypeError) ? validationError.message : "Unable to validate cart. Please try again.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // This effect hydrates minimal stored identifiers on mount and validates them against PostgreSQL.
  useEffect(() => {
    const initial = readStoredCart();
    itemsRef.current = initial;
    setStoredItems(initial);
    if (initial.length > 0) {
      void validateCart(initial);
    }
  }, [validateCart]);

  // This callback adds a size variant and refreshes server-computed prices and stock status.
  const addItem = useCallback(async (variantId: string, quantity = 1) => {
    const next = commitItems(addCartItem(itemsRef.current, variantId, quantity));
    return validateCart(next);
  }, [commitItems, validateCart]);

  // This callback updates one variant quantity capped by known server stock and re-validates.
  const updateQuantity = useCallback(async (variantId: string, quantity: number) => {
    const knownItem = cart.items.find((entry) => entry.variantId === variantId);
    const next = commitItems(updateCartItemQuantity(itemsRef.current, variantId, quantity, knownItem?.availableStock));
    return validateCart(next);
  }, [cart.items, commitItems, validateCart]);

  // This callback removes a size variant from the cart and refreshes server totals.
  const removeItem = useCallback(async (variantId: string) => {
    const next = commitItems(itemsRef.current.filter((item) => item.variantId !== variantId));
    return validateCart(next);
  }, [commitItems, validateCart]);

  // This callback empties all cart items and resets validated totals.
  const clearCart = useCallback(() => {
    itemsRef.current = [];
    setStoredItems([]);
    clearStoredCart();
    setCart(createEmptyCart());
    setError(null);
  }, []);

  // This memo derives the total item count from validated quantities when available.
  const itemCount = useMemo(() => {
    if (storedItems.length === 0) return 0;
    if (cart.items.length > 0) return cart.itemCount;
    return storedItems.reduce((sum, item) => sum + item.quantity, 0);
  }, [cart.itemCount, cart.items.length, storedItems]);

  const value = useMemo<CartContextValue>(() => ({
    storedItems,
    cart,
    itemCount,
    loading,
    error,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
    validateCart,
  }), [storedItems, cart, itemCount, loading, error, addItem, updateQuantity, removeItem, clearCart, validateCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// This hook accesses the shared cart context and enforces provider placement.
export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within a CartProvider.");
  return context;
}
