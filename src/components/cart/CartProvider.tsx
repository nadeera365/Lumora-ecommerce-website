"use client";

// This file provides hydration-safe cart state synchronized with authenticated DB routes or guest validation.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  addCartItem,
  clearStoredCart,
  createEmptyCart,
  MAX_CART_QUANTITY,
  readStoredCart,
  sanitizeStoredCart,
  updateCartItemQuantity,
  writeStoredCart,
  type ResolvedCart,
  type StoredCartItem,
} from "@/lib/cart";

// This union tracks whether cart mutations sync to PostgreSQL or guest browser storage.
export type CartSyncMode = "guest" | "database";

// This interface defines the cart state and actions exposed to storefront components.
export interface CartContextValue {
  storedItems: StoredCartItem[];
  cart: ResolvedCart;
  itemCount: number;
  loading: boolean;
  error: string | null;
  hydrated: boolean;
  mode: CartSyncMode;
  addItem: (variantId: string, quantity?: number, maxStock?: number) => Promise<ResolvedCart | null>;
  updateQuantity: (variantId: string, quantity: number, maxStock?: number) => Promise<ResolvedCart | null>;
  removeItem: (variantId: string) => Promise<ResolvedCart | null>;
  clearCart: () => Promise<void>;
  validateCart: (overrideItems?: StoredCartItem[]) => Promise<ResolvedCart | null>;
  refresh: () => Promise<ResolvedCart | null>;
}

// This context holds the shared storefront cart state and server-validated totals.
const CartContext = createContext<CartContextValue | null>(null);

// This helper extracts minimal variantId and quantity pairs from a resolved server cart.
function toStoredIdentifiers(resolved: ResolvedCart): StoredCartItem[] {
  return sanitizeStoredCart(
    resolved.items.map((item) => ({
      variantId: item.variantId,
      quantity: Math.max(1, item.requestedQuantity || item.quantity || 1),
    })),
  );
}

// This helper turns unknown fetch errors into safe user-facing cart messages.
function toSafeErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && !(error instanceof TypeError) ? error.message : fallback;
}

// This provider manages hybrid authenticated/guest cart state while keeping prices server-authoritative.
export function CartProvider({ children }: { children: ReactNode }) {
  const [storedItems, setStoredItems] = useState<StoredCartItem[]>([]);
  const [cart, setCart] = useState<ResolvedCart>(() => createEmptyCart());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [mode, setMode] = useState<CartSyncMode>("guest");
  const itemsRef = useRef<StoredCartItem[]>([]);
  const modeRef = useRef<CartSyncMode>("guest");

  // This helper updates both ref and state for the active cart synchronization mode.
  const setSyncMode = useCallback((nextMode: CartSyncMode) => {
    modeRef.current = nextMode;
    setMode(nextMode);
  }, []);

  // This helper keeps guest ref, React state, and minimal browser storage synchronized.
  const commitGuestItems = useCallback((nextItems: StoredCartItem[]) => {
    const clean = sanitizeStoredCart(nextItems);
    itemsRef.current = clean;
    setStoredItems(clean);
    writeStoredCart(clean);
    return clean;
  }, []);

  // This helper applies a server-resolved database cart without persisting it to browser storage.
  const applyDatabaseCart = useCallback((resolved: ResolvedCart) => {
    const identifiers = toStoredIdentifiers(resolved);
    itemsRef.current = identifiers;
    setStoredItems(identifiers);
    setCart(resolved);
    setError(null);
    return resolved;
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
      if (!response.ok || !body?.success || !body?.data) {
        throw new Error(body?.error?.message ?? "Unable to validate cart.");
      }
      const resolved = body.data as ResolvedCart;
      setCart(resolved);
      return resolved;
    } catch (validationError) {
      setError(toSafeErrorMessage(validationError, "Unable to validate cart. Please try again."));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // This callback reloads the cart from PostgreSQL for signed-in users or re-validates guest items.
  const refresh = useCallback(async (): Promise<ResolvedCart | null> => {
    if (modeRef.current !== "database") {
      return validateCart(itemsRef.current);
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/cart", { method: "GET" });
      if (response.status === 401 || response.status === 403) {
        // This branch quietly falls back to guest mode when no active session exists.
        setSyncMode("guest");
        const guestItems = readStoredCart();
        itemsRef.current = guestItems;
        setStoredItems(guestItems);
        setLoading(false);
        return validateCart(guestItems);
      }

      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success || !body?.data) {
        throw new Error(body?.error?.message ?? "Unable to load cart.");
      }

      if (body.data.source === "guest") {
        setSyncMode("guest");
        const guestItems = readStoredCart();
        itemsRef.current = guestItems;
        setStoredItems(guestItems);
        setLoading(false);
        return validateCart(guestItems);
      }

      return applyDatabaseCart(body.data as ResolvedCart);
    } catch (refreshError) {
      setError(toSafeErrorMessage(refreshError, "Unable to load cart. Please try again."));
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyDatabaseCart, setSyncMode, validateCart]);

  // This effect hydrates cart state after mount so SSR and initial client markup always match.
  useEffect(() => {
    let cancelled = false;

    const initializeCart = async () => {
      const guestItems = readStoredCart();
      setHydrated(true);

      try {
        const response = await fetch("/api/cart", { method: "GET" });
        if (cancelled) return;

        if (response.status === 401 || response.status === 403) {
          // This branch stays quietly in guest mode for unauthenticated shoppers.
          setSyncMode("guest");
          itemsRef.current = guestItems;
          setStoredItems(guestItems);
          if (guestItems.length > 0) {
            await validateCart(guestItems);
          }
          return;
        }

        const body = await response.json().catch(() => null);
        if (cancelled) return;

        if (response.ok && body?.success && body?.data && body.data.source !== "guest") {
          setSyncMode("database");
          applyDatabaseCart(body.data as ResolvedCart);
          return;
        }
      } catch {
        // This branch falls back quietly to guest mode if the initial session check fails.
      }

      if (cancelled) return;
      setSyncMode("guest");
      itemsRef.current = guestItems;
      setStoredItems(guestItems);
      if (guestItems.length > 0) {
        await validateCart(guestItems);
      }
    };

    void initializeCart();
    return () => {
      cancelled = true;
    };
  }, [applyDatabaseCart, setSyncMode, validateCart]);

  // This callback adds a size variant with stock clamping and syncs to DB or guest validation.
  const addItem = useCallback(async (variantId: string, quantity = 1, maxStock?: number): Promise<ResolvedCart | null> => {
    const cleanId = variantId.trim();
    if (!cleanId || !Number.isInteger(quantity) || quantity < 1) return null;

    const existingQty = itemsRef.current.find((entry) => entry.variantId === cleanId)?.quantity ?? 0;
    const knownItem = cart.items.find((entry) => entry.variantId === cleanId);
    const effectiveMaxStock = typeof maxStock === "number" ? maxStock : knownItem?.availableStock;

    if (typeof effectiveMaxStock === "number") {
      if (effectiveMaxStock <= 0) {
        setError("This size is currently out of stock.");
        return null;
      }
      if (existingQty >= effectiveMaxStock) {
        setError(`Only ${effectiveMaxStock} left in stock.`);
        return null;
      }
    }

    const desiredQuantity = existingQty + quantity;
    const targetQuantity = typeof effectiveMaxStock === "number"
      ? Math.min(MAX_CART_QUANTITY, effectiveMaxStock, desiredQuantity)
      : Math.min(MAX_CART_QUANTITY, desiredQuantity);

    if (modeRef.current === "database") {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/cart/items", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ variantId: cleanId, quantity: targetQuantity }),
        });
        if (response.status === 401 || response.status === 403) {
          // This branch falls back quietly to guest validation if the session expired.
          setSyncMode("guest");
          const fallbackItems = commitGuestItems(addCartItem(itemsRef.current, cleanId, targetQuantity - existingQty));
          setLoading(false);
          return validateCart(fallbackItems);
        }

        const body = await response.json().catch(() => null);
        if (!response.ok || !body?.success || !body?.data) {
          throw new Error(body?.error?.message ?? "Unable to add item to cart.");
        }

        if (body.data.source === "guest") {
          setSyncMode("guest");
          const fallbackItems = commitGuestItems(addCartItem(itemsRef.current, cleanId, targetQuantity - existingQty));
          setLoading(false);
          return validateCart(fallbackItems);
        }

        return applyDatabaseCart(body.data as ResolvedCart);
      } catch (addError) {
        setError(toSafeErrorMessage(addError, "Unable to add item to cart. Please try again."));
        return null;
      } finally {
        setLoading(false);
      }
    }

    const delta = Math.max(1, targetQuantity - existingQty);
    const next = commitGuestItems(addCartItem(itemsRef.current, cleanId, delta));
    return validateCart(next);
  }, [applyDatabaseCart, cart.items, commitGuestItems, setSyncMode, validateCart]);

  // This callback removes a size variant from DB or guest storage and refreshes totals.
  const removeItem = useCallback(async (variantId: string): Promise<ResolvedCart | null> => {
    const cleanId = variantId.trim();
    if (!cleanId) return null;

    if (modeRef.current === "database") {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/cart/items/${encodeURIComponent(cleanId)}`, {
          method: "DELETE",
        });
        if (response.status === 401 || response.status === 403) {
          setSyncMode("guest");
          const fallbackItems = commitGuestItems(itemsRef.current.filter((item) => item.variantId !== cleanId));
          setLoading(false);
          return validateCart(fallbackItems);
        }
        if (!response.ok && response.status !== 404) {
          const body = await response.json().catch(() => null);
          throw new Error(body?.error?.message ?? "Unable to remove cart item.");
        }
        setLoading(false);
        return refresh();
      } catch (removeError) {
        setError(toSafeErrorMessage(removeError, "Unable to remove cart item. Please try again."));
        return null;
      } finally {
        setLoading(false);
      }
    }

    const next = commitGuestItems(itemsRef.current.filter((item) => item.variantId !== cleanId));
    return validateCart(next);
  }, [commitGuestItems, refresh, setSyncMode, validateCart]);

  // This callback updates one variant quantity capped by known server stock and re-validates.
  const updateQuantity = useCallback(async (variantId: string, quantity: number, maxStock?: number): Promise<ResolvedCart | null> => {
    const cleanId = variantId.trim();
    if (!cleanId) return null;
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return removeItem(cleanId);
    }

    const knownItem = cart.items.find((entry) => entry.variantId === cleanId);
    const effectiveMaxStock = typeof maxStock === "number" ? maxStock : knownItem?.availableStock;
    const upperBound = typeof effectiveMaxStock === "number" && effectiveMaxStock > 0
      ? Math.min(MAX_CART_QUANTITY, effectiveMaxStock)
      : MAX_CART_QUANTITY;
    const bounded = Math.max(1, Math.min(upperBound, quantity));

    if (modeRef.current === "database") {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/cart/items", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ variantId: cleanId, quantity: bounded }),
        });
        if (response.status === 401 || response.status === 403) {
          setSyncMode("guest");
          const fallbackItems = commitGuestItems(updateCartItemQuantity(itemsRef.current, cleanId, bounded, effectiveMaxStock));
          setLoading(false);
          return validateCart(fallbackItems);
        }

        const body = await response.json().catch(() => null);
        if (!response.ok || !body?.success || !body?.data) {
          throw new Error(body?.error?.message ?? "Unable to update cart item.");
        }

        if (body.data.source === "guest") {
          setSyncMode("guest");
          const fallbackItems = commitGuestItems(updateCartItemQuantity(itemsRef.current, cleanId, bounded, effectiveMaxStock));
          setLoading(false);
          return validateCart(fallbackItems);
        }

        return applyDatabaseCart(body.data as ResolvedCart);
      } catch (updateError) {
        setError(toSafeErrorMessage(updateError, "Unable to update cart item. Please try again."));
        return null;
      } finally {
        setLoading(false);
      }
    }

    const next = commitGuestItems(updateCartItemQuantity(itemsRef.current, cleanId, bounded, effectiveMaxStock));
    return validateCart(next);
  }, [applyDatabaseCart, cart.items, commitGuestItems, removeItem, setSyncMode, validateCart]);

  // This callback empties all cart items across DB or guest storage and resets validated totals.
  const clearCart = useCallback(async () => {
    if (modeRef.current === "database") {
      const currentItems = [...itemsRef.current];
      setLoading(true);
      setError(null);
      try {
        await Promise.all(
          currentItems.map((item) =>
            fetch(`/api/cart/items/${encodeURIComponent(item.variantId)}`, { method: "DELETE" }),
          ),
        );
      } catch {
        setError("Unable to clear cart. Please try again.");
        setLoading(false);
        return;
      } finally {
        setLoading(false);
      }
    }

    itemsRef.current = [];
    setStoredItems([]);
    clearStoredCart();
    setCart(createEmptyCart());
    setError(null);
  }, []);

  // This memo derives the hydration-safe item count from validated quantities when available.
  const itemCount = useMemo(() => {
    if (!hydrated) return 0;
    if (cart.items.length > 0) return cart.itemCount;
    if (storedItems.length === 0) return 0;
    return storedItems.reduce((sum, item) => sum + item.quantity, 0);
  }, [cart.itemCount, cart.items.length, hydrated, storedItems]);

  const value = useMemo<CartContextValue>(() => ({
    storedItems,
    cart,
    itemCount,
    loading,
    error,
    hydrated,
    mode,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
    validateCart,
    refresh,
  }), [storedItems, cart, itemCount, loading, error, hydrated, mode, addItem, updateQuantity, removeItem, clearCart, validateCart, refresh]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// This hook accesses the shared cart context and enforces provider placement.
export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within a CartProvider.");
  return context;
}

// This hook safely reads the cart context when a component may render outside CartProvider.
export function useOptionalCart(): CartContextValue | null {
  return useContext(CartContext);
}
