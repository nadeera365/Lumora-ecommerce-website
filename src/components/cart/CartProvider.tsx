"use client";

// This file provides hydration-safe cart state synchronized with authenticated DB routes or guest validation.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useOptionalCustomerAuthModal } from "@/components/auth/CustomerAuthModalContext";
import {
  addCartItem,
  CART_STORAGE_KEY,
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
  const authContext = useOptionalCustomerAuthModal();
  const [storedItems, setStoredItems] = useState<StoredCartItem[]>([]);
  const [cart, setCart] = useState<ResolvedCart>(() => createEmptyCart());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [mode, setMode] = useState<CartSyncMode>("guest");
  const itemsRef = useRef<StoredCartItem[]>([]);
  const modeRef = useRef<CartSyncMode>("guest");
  const mountedRef = useRef(true);
  const lastSyncedAuthKeyRef = useRef<string | null>(null);
  const activeSyncKeyRef = useRef<string | null>(null);

  // This key tracks guest vs. authenticated user transitions cleanly across login and logout.
  const authSyncKey = authContext === null
    ? "standalone"
    : authContext.isAuthenticated
      ? (authContext.user?.id ? `user:${authContext.user.id}` : "user:authenticated")
      : "guest";

  // This effect tracks live mount state across React StrictMode mount/unmount cycles.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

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

  // This helper merges sanitized guest localStorage items into the authenticated database cart safely.
  const mergeGuestItemsIntoDatabase = useCallback(async (guestItems: StoredCartItem[]): Promise<boolean> => {
    const cleanGuestItems = sanitizeStoredCart(guestItems);
    if (cleanGuestItems.length === 0) return true;

    const remainingItems: StoredCartItem[] = [];
    let hadTransientFailure = false;

    for (let index = 0; index < cleanGuestItems.length; index += 1) {
      const item = cleanGuestItems[index];
      try {
        const response = await fetch("/api/cart/items", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ variantId: item.variantId, quantity: item.quantity }),
        });

        if (response.status === 401 || response.status === 403) {
          // This branch aborts merging without discarding guest items when no active session exists.
          return false;
        }

        const body = await response.json().catch(() => null);
        if (response.ok && body?.data?.source === "guest") {
          return false;
        }

        if (!response.ok) {
          // This branch handles domain rejections (OOS/inactive) gracefully while keeping unmerged items tracked.
          if (response.status >= 500) {
            hadTransientFailure = true;
          }
          remainingItems.push(item);
        }
      } catch {
        // This branch retains the current and any unattempted items when a transient network error occurs.
        hadTransientFailure = true;
        remainingItems.push(...cleanGuestItems.slice(index));
        break;
      }
    }

    // This block clears storage only when all guest items merged without transient failure.
    if (remainingItems.length === 0 && !hadTransientFailure) {
      clearStoredCart();
    } else {
      writeStoredCart(remainingItems);
    }
    return true;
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

  // This effect hydrates and re-syncs cart state across initial mount, guest-to-auth merges, and logout resets.
  useEffect(() => {
    if (lastSyncedAuthKeyRef.current === authSyncKey) return;
    if (activeSyncKeyRef.current === authSyncKey) return;

    const previousKey = lastSyncedAuthKeyRef.current;
    activeSyncKeyRef.current = authSyncKey;

    const synchronizeCartForAuth = async () => {
      const guestItems = readStoredCart();
      if (mountedRef.current) setHydrated(true);

      // This branch resets cleanly to guest mode when transitioning from an authenticated session to logged out.
      if (previousKey !== null && previousKey.startsWith("user:") && authSyncKey === "guest") {
        if (!mountedRef.current) return;
        setSyncMode("guest");
        itemsRef.current = guestItems;
        setStoredItems(guestItems);
        setError(null);
        if (guestItems.length > 0) {
          await validateCart(guestItems);
        } else {
          setCart(createEmptyCart());
        }
        lastSyncedAuthKeyRef.current = authSyncKey;
        activeSyncKeyRef.current = null;
        return;
      }

      try {
        // This branch merges guest localStorage identifiers into PostgreSQL upon authenticated login or mount.
        if (authSyncKey.startsWith("user:") && guestItems.length > 0) {
          const canContinue = await mergeGuestItemsIntoDatabase(guestItems);
          if (!mountedRef.current) return;
          if (!canContinue) {
            setSyncMode("guest");
            itemsRef.current = guestItems;
            setStoredItems(guestItems);
            await validateCart(guestItems);
            lastSyncedAuthKeyRef.current = authSyncKey;
            activeSyncKeyRef.current = null;
            return;
          }
        }

        const response = await fetch("/api/cart", { method: "GET" });
        if (!mountedRef.current) return;

        if (response.status === 401 || response.status === 403) {
          // This branch stays quietly in guest mode for unauthenticated shoppers.
          setSyncMode("guest");
          itemsRef.current = guestItems;
          setStoredItems(guestItems);
          if (guestItems.length > 0) {
            await validateCart(guestItems);
          } else {
            setCart(createEmptyCart());
          }
          lastSyncedAuthKeyRef.current = authSyncKey;
          activeSyncKeyRef.current = null;
          return;
        }

        const body = await response.json().catch(() => null);
        if (!mountedRef.current) return;

        if (response.ok && body?.success && body?.data && body.data.source !== "guest") {
          setSyncMode("database");
          applyDatabaseCart(body.data as ResolvedCart);
          lastSyncedAuthKeyRef.current = authSyncKey;
          activeSyncKeyRef.current = null;
          return;
        }
      } catch {
        // This branch falls back quietly to guest mode if the session check fails.
      }

      if (!mountedRef.current) return;
      setSyncMode("guest");
      itemsRef.current = guestItems;
      setStoredItems(guestItems);
      if (guestItems.length > 0) {
        await validateCart(guestItems);
      } else {
        setCart(createEmptyCart());
      }
      lastSyncedAuthKeyRef.current = authSyncKey;
      activeSyncKeyRef.current = null;
    };

    void synchronizeCartForAuth();
  }, [applyDatabaseCart, authSyncKey, mergeGuestItemsIntoDatabase, setSyncMode, validateCart]);

  // This effect keeps guest cart state synchronized when another browser tab updates localStorage.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleStorage = (event: StorageEvent) => {
      if (modeRef.current !== "guest") return;
      if (event.key !== null && event.key !== CART_STORAGE_KEY) return;
      const nextItems = readStoredCart();
      itemsRef.current = nextItems;
      setStoredItems(nextItems);
      void validateCart(nextItems);
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, [validateCart]);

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

  // This callback empties all cart items across DB or guest storage and verifies every DB delete succeeded.
  const clearCart = useCallback(async () => {
    if (modeRef.current === "database") {
      const currentItems = [...itemsRef.current];
      setLoading(true);
      setError(null);
      try {
        const results = await Promise.all(
          currentItems.map(async (item) => {
            const response = await fetch(`/api/cart/items/${encodeURIComponent(item.variantId)}`, { method: "DELETE" });
            return { variantId: item.variantId, ok: response.ok || response.status === 404 };
          }),
        );
        const failedIds = new Set(results.filter((entry) => !entry.ok).map((entry) => entry.variantId));
        if (failedIds.size > 0) {
          // This branch preserves items whose server deletes failed and surfaces a clear recovery error.
          const remainingIdentifiers = currentItems.filter((item) => failedIds.has(item.variantId));
          itemsRef.current = remainingIdentifiers;
          setStoredItems(remainingIdentifiers);
          setCart((previous) => {
            const keptItems = previous.items.filter((item) => failedIds.has(item.variantId));
            const nextItemCount = keptItems.reduce((sum, entry) => sum + entry.quantity, 0);
            const nextSubtotalLkr = keptItems.reduce((sum, entry) => sum + entry.lineTotalLkr, 0);
            const nextValid = keptItems.every((entry) => entry.isValid);
            return {
              items: keptItems,
              itemCount: nextItemCount,
              subtotalLkr: nextSubtotalLkr,
              shippingLkr: 0,
              totalLkr: nextSubtotalLkr,
              isValid: nextValid,
              hasIssues: !nextValid,
            };
          });
          setError("Unable to clear all items from your cart. Please try again.");
          return;
        }
      } catch {
        setError("Unable to clear cart. Please try again.");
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
