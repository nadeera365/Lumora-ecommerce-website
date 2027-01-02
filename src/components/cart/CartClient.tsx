"use client";

// This file renders the interactive storefront cart backed by server-validated prices and stock.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, RefreshCw, ShoppingBag, Trash2 } from "lucide-react";
import { useState } from "react";
import { useOptionalCustomerAuthModal } from "@/components/auth/CustomerAuthModalContext";
import { useCart } from "@/components/cart/CartProvider";
import { QuantityStepper } from "@/components/common";
import { SafeImage } from "@/components/shop/SafeImage";
import { Badge, Button, Card, CardContent, CardFooter, CardHeader, CardTitle, EmptyState, Modal } from "@/components/ui";
import type { ValidatedCartItem } from "@/lib/cart";
import { formatLkr } from "@/lib/currency";

// This helper renders the appropriate availability warning and quick-fix button for one line item.
function CartItemIssueNotice({
  item,
  busy,
  onAdjust,
  onRemove,
}: {
  item: ValidatedCartItem;
  busy: boolean;
  onAdjust: (variantId: string, quantity: number, maxStock: number) => void;
  onRemove: (variantId: string) => void;
}) {
  if (item.status === "OK") return null;

  if (item.status === "INSUFFICIENT_STOCK") {
    return (
      <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-warning-bg px-3.5 py-2.5 text-sm text-warning">
        <span className="flex items-center gap-2">
          <AlertTriangle size={16} aria-hidden="true" />
          Only {item.availableStock} left in stock (requested {item.requestedQuantity}).
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => onAdjust(item.variantId, item.availableStock, item.availableStock)}
        >
          Adjust to {item.availableStock}
        </Button>
      </div>
    );
  }

  const label = item.status === "OUT_OF_STOCK"
    ? (item.issue ?? "This size is currently out of stock.")
    : (item.issue ?? "This item is no longer available.");

  return (
    <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-danger-bg px-3.5 py-2.5 text-sm text-danger">
      <span className="flex items-center gap-2">
        <AlertTriangle size={16} aria-hidden="true" />
        {label}
      </span>
      <Button size="sm" variant="danger" disabled={busy} onClick={() => onRemove(item.variantId)}>
        Remove item
      </Button>
    </div>
  );
}

// This component displays server-resolved cart items, stock issue resolvers, and whole-LKR totals.
export function CartClient() {
  const router = useRouter();
  const authModal = useOptionalCustomerAuthModal();
  const isAuthenticated = Boolean(authModal?.isAuthenticated);
  const { cart, storedItems, loading, error, hydrated, updateQuantity, removeItem, clearCart, refresh } = useCart();
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [mutatingVariantId, setMutatingVariantId] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);

  // This handler updates a single variant quantity and refreshes authoritative server totals.
  const handleQuantityChange = async (variantId: string, nextQuantity: number, maxStock?: number) => {
    setMutatingVariantId(variantId);
    try {
      await updateQuantity(variantId, nextQuantity, maxStock);
    } finally {
      setMutatingVariantId(null);
    }
  };

  // This handler removes a single variant from the cart and refreshes authoritative server totals.
  const handleRemove = async (variantId: string) => {
    setMutatingVariantId(variantId);
    try {
      await removeItem(variantId);
    } finally {
      setMutatingVariantId(null);
    }
  };

  // This handler confirms clearing every item in the cart and closes the confirmation modal.
  const handleConfirmClear = async () => {
    setIsClearing(true);
    try {
      await clearCart();
      setIsClearModalOpen(false);
    } finally {
      setIsClearing(false);
    }
  };

  // This branch renders a clean loading card while initial cart validation is in progress.
  if (!hydrated || (loading && cart.items.length === 0 && !error)) {
    return (
      <Card>
        <CardContent className="py-16 text-center">
          <p role="status" className="text-sm font-medium text-muted">Loading your cart...</p>
        </CardContent>
      </Card>
    );
  }

  // This branch renders a recoverable error card when initial validation fails with no resolved items.
  if (error && cart.items.length === 0) {
    return (
      <Card>
        <CardContent className="grid justify-items-center gap-4 py-14 text-center">
          <div role="alert" className="rounded-xl border border-border bg-danger-bg px-4 py-3 text-sm text-danger">
            {error}
          </div>
          <Button variant="primary" leadingIcon={<RefreshCw size={16} aria-hidden="true" />} onClick={() => void refresh()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  // This branch renders the shared EmptyState when no cart items are present.
  if (cart.items.length === 0 && storedItems.length === 0) {
    return (
      <EmptyState
        icon={<ShoppingBag size={22} aria-hidden="true" />}
        title="Your cart is empty"
        description="Explore Lumora clothing essentials and add your preferred sizes to begin."
        action={
          <Link
            href="/shop"
            className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:bg-accent"
          >
            Continue Shopping
          </Link>
        }
      />
    );
  }

  const checkoutDisabled = cart.items.length === 0 || loading || cart.hasIssues || !cart.isValid;

  // This handler opens customer sign-in over /cart for guests or navigates signed-in shoppers to /checkout.
  const handleProceedToCheckout = () => {
    if (checkoutDisabled) return;
    if (!isAuthenticated) {
      if (authModal) {
        authModal.openAuthModal("login");
      } else {
        router.push("/login?next=/checkout");
      }
      return;
    }
    router.push("/checkout");
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr] lg:items-start">
      {/* This section lists all server-resolved cart line items and any inline availability warnings. */}
      <section aria-label="Cart items" className="grid gap-4">
        {error ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-danger-bg px-4 py-3 text-sm text-danger">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={() => void refresh()}>
              Retry
            </Button>
          </div>
        ) : null}

        {cart.items.map((item) => {
          const isUnavailable = item.status === "MISSING" || item.status === "INACTIVE";
          const isOutOfStock = item.status === "OUT_OF_STOCK";
          const isItemBusy = loading || mutatingVariantId === item.variantId;
          const displayQuantity = item.status === "INSUFFICIENT_STOCK" ? item.requestedQuantity : item.quantity;

          return (
            <Card key={item.variantId} data-testid={`cart-item-${item.variantId}`}>
              <CardContent className="p-5 sm:p-6">
                <div className="flex flex-col gap-5 sm:flex-row">
                  {/* This thumbnail uses SafeImage so missing or invalid URLs fall back cleanly. */}
                  <div className="relative aspect-[3/4] w-24 shrink-0 overflow-hidden rounded-xl border border-border bg-background sm:w-28">
                    <SafeImage
                      src={item.image}
                      alt={item.name ?? "Unavailable clothing item"}
                      fill
                      sizes="112px"
                      className="object-cover"
                    />
                  </div>

                  {/* This column displays server-derived product details, badges, price, and controls. */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        {item.slug && item.name ? (
                          <Link href={`/product/${item.slug}`} className="font-serif text-xl font-semibold text-muted transition hover:text-accent">
                            {item.name}
                          </Link>
                        ) : (
                          <p className="font-serif text-xl font-semibold text-muted">Unavailable item</p>
                        )}

                        <div className="mt-2 flex flex-wrap gap-2">
                          {item.size ? <Badge variant="accent">Size {item.size}</Badge> : null}
                          {item.gender ? <Badge>{item.gender}</Badge> : null}
                          {item.category ? <Badge>{item.category}</Badge> : null}
                          {isUnavailable ? <Badge variant="danger">Unavailable</Badge> : null}
                          {isOutOfStock ? <Badge variant="danger">Out of stock</Badge> : null}
                          {item.status === "INSUFFICIENT_STOCK" ? <Badge variant="warning">Insufficient stock</Badge> : null}
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-base font-semibold text-muted">{formatLkr(item.lineTotalLkr)}</p>
                        {!isUnavailable ? (
                          <p className="mt-1 text-xs text-muted">{formatLkr(item.unitPriceLkr)} each</p>
                        ) : null}
                      </div>
                    </div>

                    {/* This row exposes the shared stock-capped QuantityStepper and line removal. */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {!isUnavailable && !isOutOfStock ? (
                        <div className="flex items-center gap-2.5">
                          <QuantityStepper
                            value={displayQuantity}
                            maxStock={item.availableStock}
                            disabled={isItemBusy}
                            itemLabel={item.name ?? item.variantId}
                            onChange={(nextValue) => void handleQuantityChange(item.variantId, nextValue, item.availableStock)}
                          />
                          <span className="text-xs text-muted">
                            {item.availableStock} in stock
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted">Quantity unavailable</span>
                      )}

                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={isItemBusy}
                        leadingIcon={<Trash2 size={14} aria-hidden="true" />}
                        aria-label={`Remove ${item.name ?? "unavailable item"}`}
                        onClick={() => void handleRemove(item.variantId)}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>

                <CartItemIssueNotice
                  item={item}
                  busy={isItemBusy}
                  onAdjust={(variantId, nextQty, stock) => void handleQuantityChange(variantId, nextQty, stock)}
                  onRemove={(variantId) => void handleRemove(variantId)}
                />
              </CardContent>
            </Card>
          );
        })}
      </section>

      {/* This card displays server-computed whole-LKR totals, free shipping, and checkout readiness. */}
      <aside aria-label="Order summary">
        <Card>
          <CardHeader>
            <CardTitle>Order Summary</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <dl className="grid gap-3 text-sm text-muted">
              <div className="flex items-center justify-between">
                <dt>Items ({cart.itemCount})</dt>
                <dd className="font-semibold">{formatLkr(cart.subtotalLkr)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt>Shipping</dt>
                <dd className="font-semibold text-success">Free ({formatLkr(cart.shippingLkr)})</dd>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3 text-base font-semibold">
                <dt>Total</dt>
                <dd>{formatLkr(cart.totalLkr)}</dd>
              </div>
            </dl>

            {cart.hasIssues ? (
              <p role="status" className="rounded-xl border border-border bg-warning-bg px-3.5 py-2.5 text-xs leading-5 text-warning">
                Resolve unavailable or low-stock items before proceeding to checkout.
              </p>
            ) : null}

            {!isAuthenticated ? (
              <p role="note" className="rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs leading-5 text-muted">
                Sign in required to place an order — your cart items will be saved.
              </p>
            ) : null}

            <Button
              size="lg"
              fullWidth
              disabled={checkoutDisabled}
              onClick={handleProceedToCheckout}
            >
              Proceed to Checkout
            </Button>
          </CardContent>
          <CardFooter className="flex-wrap">
            <Link href="/shop" className="text-sm font-medium text-muted underline hover:text-accent">
              Continue Shopping
            </Link>
            <Button
              size="sm"
              variant="outline"
              disabled={loading || cart.items.length === 0}
              onClick={() => setIsClearModalOpen(true)}
            >
              Clear Cart
            </Button>
          </CardFooter>
        </Card>
      </aside>

      {/* This modal confirms clearing all cart items to prevent accidental loss. */}
      <Modal
        open={isClearModalOpen}
        onClose={() => setIsClearModalOpen(false)}
        title="Clear your cart?"
        description="This removes all clothing items currently in your shopping bag."
        footer={
          <>
            <Button variant="outline" disabled={isClearing} onClick={() => setIsClearModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" isLoading={isClearing} onClick={() => void handleConfirmClear()}>
              Confirm Clear Cart
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-muted">
          You can add items again anytime from the Lumora catalog while stock remains available.
        </p>
      </Modal>
    </div>
  );
}
