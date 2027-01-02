"use client";

// This file renders the storefront COD and PayHere checkout form, authoritative cart summary, and order confirmation view.
import Link from "next/link";
import { AlertTriangle, Banknote, CheckCircle2, CreditCard, Lock, ShoppingBag } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useOptionalCustomerAuthModal } from "@/components/auth/CustomerAuthModalContext";
import { useCart } from "@/components/cart/CartProvider";
import { PillAction } from "@/components/common";
import { PayHereNoticeBanner } from "@/components/orders/PayHereNoticeBanner";
import { SafeImage } from "@/components/shop/SafeImage";
import { Badge, Button, Card, CardContent, CardFooter, CardHeader, CardTitle, EmptyState, Input } from "@/components/ui";
import { formatLkr } from "@/lib/currency";
import {
  formatPaymentMethod,
  getOrderStatusBadgeVariant,
  getPaymentStatusBadgeVariant,
  type ClientOrder,
  type ClientPayHereCheckout,
  type PayHereNoticeState,
  type PaymentMethodValue,
} from "@/lib/order-ui";

// This interface defines server-derived PayHere availability and safe return/cancel notice props.
export interface CheckoutClientProps {
  payhereEnabled?: boolean;
  paymentNotice?: PayHereNoticeState;
  paymentOrderNo?: string;
}

// This type tracks inline client validation messages for delivery contact fields.
type CheckoutFieldErrors = Partial<Record<"name" | "email" | "phone" | "address" | "city", string>>;

// This pattern checks basic email structure before calling POST /api/orders.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// This helper validates the server-signed PayHere redirect payload before creating a POST form.
function isValidPayHereCheckout(value: unknown): value is ClientPayHereCheckout {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { actionUrl?: unknown; fields?: unknown };
  if (typeof candidate.actionUrl !== "string" || !candidate.actionUrl.startsWith("https://")) {
    return false;
  }
  if (!candidate.fields || typeof candidate.fields !== "object" || Array.isArray(candidate.fields)) {
    return false;
  }
  const entries = Object.entries(candidate.fields as Record<string, unknown>);
  return entries.length > 0 && entries.every(([, entryValue]) => typeof entryValue === "string");
}

// This helper builds and submits a temporary hidden HTML POST form to redirect cleanly to PayHere Hosted Checkout.
export function submitPayHereRedirectForm(actionUrl: string, fields: Record<string, string>): HTMLFormElement {
  if (!actionUrl.startsWith("https://")) {
    throw new Error("Invalid PayHere checkout URL.");
  }

  const form = document.createElement("form");
  form.method = "POST";
  form.action = actionUrl;
  form.style.display = "none";
  form.setAttribute("data-payhere-redirect-form", "true");

  // This loop appends every server-signed PayHere checkout parameter as a hidden form input.
  for (const [key, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = key;
    input.value = value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
  return form;
}

// This helper validates shipping fields against the Module 4A server Zod bounds.
function validateDeliveryFields(fields: {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
}): CheckoutFieldErrors {
  const errors: CheckoutFieldErrors = {};
  if (fields.name.trim().length < 2) errors.name = "Customer name must be at least 2 characters.";
  else if (fields.name.trim().length > 120) errors.name = "Customer name is too long.";

  if (!EMAIL_PATTERN.test(fields.email.trim())) errors.email = "A valid email address is required.";
  else if (fields.email.trim().length > 160) errors.email = "Email is too long.";

  if (fields.phone.trim().length < 7) errors.phone = "A valid phone number is required.";
  else if (fields.phone.trim().length > 30) errors.phone = "Phone number is too long.";

  if (fields.address.trim().length < 5) errors.address = "Delivery address must be at least 5 characters.";
  else if (fields.address.trim().length > 300) errors.address = "Delivery address is too long.";

  if (fields.city.trim().length < 2) errors.city = "City is required.";
  else if (fields.city.trim().length > 100) errors.city = "City name is too long.";

  return errors;
}

// This component orchestrates COD and PayHere checkout without sending client-side pricing or hashes to the server.
export function CheckoutClient({
  payhereEnabled = false,
  paymentNotice,
  paymentOrderNo,
}: CheckoutClientProps) {
  const { cart, storedItems, loading, error: cartError, hydrated, mode, clearCart, refresh } = useCart();
  const authModal = useOptionalCustomerAuthModal();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodValue>("COD");
  const [fieldErrors, setFieldErrors] = useState<CheckoutFieldErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [redirectingToPayHere, setRedirectingToPayHere] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<ClientOrder | null>(null);

  // This effect politely pre-fills name and email from the safe in-memory auth context when fields are blank.
  useEffect(() => {
    if (!authModal?.user) return;
    if (authModal.user.name) setName((current) => current || authModal.user?.name || "");
    if (authModal.user.email) setEmail((current) => current || authModal.user?.email || "");
  }, [authModal?.user]);

  // This effect resets payment selection back to COD if PayHere availability is disabled.
  useEffect(() => {
    if (!payhereEnabled && paymentMethod === "PAYHERE") {
      setPaymentMethod("COD");
    }
  }, [payhereEnabled, paymentMethod]);

  // This helper clears one field error when the shopper edits that input.
  const clearFieldError = (field: keyof CheckoutFieldErrors) => {
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  };

  // This handler validates delivery details, posts variant IDs and quantities only, and handles COD or PayHere redirect.
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || redirectingToPayHere) return;

    const validationErrors = validateDeliveryFields({ name, email, phone, address, city });
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setSubmitError("Please fix the highlighted delivery details before placing your order.");
      return;
    }

    const activePaymentMethod: PaymentMethodValue = payhereEnabled ? paymentMethod : "COD";
    setFieldErrors({});
    setSubmitError("");
    setSubmitting(true);

    // This payload strictly excludes client prices, subtotals, shipping, totals, hashes, status, and userId.
    const payload = {
      items: cart.items.map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
      })),
      customer: {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim(),
      },
      paymentMethod: activePaymentMethod,
    };

    let redirected = false;
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => null);

      if (response.status === 401) {
        // This branch handles expired or revoked sessions by prompting sign-in without losing form input.
        setSubmitError("Please sign in to place your order. Your session may have expired.");
        authModal?.openAuthModal("login");
        return;
      }

      if (response.status === 503) {
        // This branch surfaces PayHere unavailability cleanly so the shopper can switch to COD or retry later.
        setSubmitError(
          body?.error?.message ?? "Online payment service is currently unavailable. Cash on Delivery is available.",
        );
        return;
      }

      if (!response.ok || !body?.success || !body?.data) {
        setSubmitError(body?.error?.message ?? "Unable to place your order. Please review your details and try again.");
        if (response.status === 409) {
          // This refresh pulls updated live stock counts after an inventory conflict.
          void refresh();
        }
        return;
      }

      // This branch validates the server-signed PayHere payload, resets client cart state, and submits the POST redirect form.
      if (activePaymentMethod === "PAYHERE") {
        const payhere = (body.data as { payhere?: unknown }).payhere;
        if (!isValidPayHereCheckout(payhere)) {
          setSubmitError("Unable to start PayHere checkout right now. Please check your order in Account or Tracking.");
          return;
        }

        setRedirectingToPayHere(true);
        if (mode === "database") {
          await refresh();
        } else {
          await clearCart();
        }

        submitPayHereRedirectForm(payhere.actionUrl, payhere.fields);
        redirected = true;
        return;
      }

      const createdOrder = body.data as ClientOrder;
      setConfirmedOrder(createdOrder);

      // This cleanup refreshes DB cart state without redundant DELETE calls or clears any local cart fallback.
      if (mode === "database") {
        await refresh();
      } else {
        await clearCart();
      }
    } catch {
      setRedirectingToPayHere(false);
      setSubmitError("Network error while placing your order. Please try again.");
    } finally {
      if (!redirected) {
        setSubmitting(false);
      }
    }
  };

  // This branch renders a calm transition screen while the browser posts the server-signed form to PayHere.
  if (redirectingToPayHere) {
    return (
      <Card data-testid="payhere-redirecting">
        <CardContent className="grid justify-items-center gap-2 py-16 text-center">
          <Badge variant="accent">PayHere Hosted Checkout</Badge>
          <p role="status" className="text-base font-semibold text-primary">
            Redirecting to PayHere...
          </p>
          <p className="max-w-md text-sm text-muted">
            Please wait while we transfer you securely to PayHere to complete your payment in Sri Lankan Rupees.
          </p>
        </CardContent>
      </Card>
    );
  }

  // This branch renders the completed order confirmation summary with tracking and account links.
  if (confirmedOrder) {
    return (
      <section aria-label="Order confirmation" className="grid gap-6">
        <Card className="border-border bg-surface">
          <CardHeader className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-success-bg text-success">
                <CheckCircle2 size={22} aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-success">Order confirmed</p>
                <CardTitle className="mt-1">Thank you for your order, {confirmedOrder.customerName}</CardTitle>
                <p className="mt-1 text-sm text-muted">
                  Keep your order number handy to follow delivery progress at any time.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={getOrderStatusBadgeVariant(confirmedOrder.status)}>{confirmedOrder.status}</Badge>
              <Badge>{formatPaymentMethod(confirmedOrder.paymentMethod)}</Badge>
              <Badge variant={getPaymentStatusBadgeVariant(confirmedOrder.paymentStatus)}>
                {confirmedOrder.paymentStatus}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div className="grid gap-4">
              <div className="rounded-xl border border-border bg-background p-4">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">Order Number</p>
                <p data-testid="confirmed-order-no" className="mt-1 font-mono text-lg font-bold text-primary">
                  {confirmedOrder.orderNo}
                </p>
              </div>

              <div className="grid gap-3">
                <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-muted">Items ordered</h3>
                {confirmedOrder.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-primary">{item.name}</p>
                      <p className="text-xs text-muted">
                        Size {item.size} · Qty {item.quantity} × {formatLkr(item.priceLkr)}
                      </p>
                    </div>
                    <p className="font-semibold text-primary">{formatLkr(item.lineTotalLkr)}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid content-start gap-4">
              <div className="rounded-xl border border-border bg-background p-4 text-sm">
                <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-muted">Delivery Summary</h3>
                <dl className="mt-3 grid gap-1.5 text-muted">
                  <div className="font-semibold text-primary">{confirmedOrder.customerName}</div>
                  <div>{confirmedOrder.email}</div>
                  <div>{confirmedOrder.phone}</div>
                  <div>{confirmedOrder.address}</div>
                  <div>{confirmedOrder.city}</div>
                </dl>
              </div>

              <div className="rounded-xl border border-border bg-background p-4">
                <dl className="grid gap-2.5 text-sm text-muted">
                  <div className="flex items-center justify-between">
                    <dt>Subtotal</dt>
                    <dd className="font-semibold text-primary">{formatLkr(confirmedOrder.subtotalLkr)}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt>Shipping</dt>
                    <dd className="font-semibold text-success">Free ({formatLkr(0)})</dd>
                  </div>
                  <div className="flex items-center justify-between border-t border-border pt-2.5 text-base font-semibold text-primary">
                    <dt>Total</dt>
                    <dd>{formatLkr(confirmedOrder.totalLkr)}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </CardContent>

          <CardFooter className="flex-wrap justify-start gap-3">
            <PillAction
              href={`/tracking?orderNo=${encodeURIComponent(confirmedOrder.orderNo)}`}
              variant="solid"
              size="md"
            >
              Track Order
            </PillAction>
            {authModal?.isAuthenticated ? (
              <PillAction href="/account" variant="outline" size="md">
                View My Orders
              </PillAction>
            ) : null}
            <PillAction href="/shop" variant="outline" size="md" showArrow={false}>
              Continue Shopping
            </PillAction>
          </CardFooter>
        </Card>
      </section>
    );
  }

  // This branch renders a clean status card while initial cart validation completes.
  if (!hydrated || (loading && cart.items.length === 0 && !cartError)) {
    return (
      <div className="grid gap-6">
        <PayHereNoticeBanner notice={paymentNotice} orderNo={paymentOrderNo} />
        <Card>
          <CardContent className="py-16 text-center">
            <p role="status" className="text-sm font-medium text-muted">Preparing your checkout...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // This branch guides shoppers back to the catalog when the shopping bag is empty while preserving PayHere notices.
  if (cart.items.length === 0 && storedItems.length === 0) {
    return (
      <div className="grid gap-6">
        <PayHereNoticeBanner notice={paymentNotice} orderNo={paymentOrderNo} />
        <EmptyState
          icon={<ShoppingBag size={22} aria-hidden="true" />}
          title="Your cart is empty"
          description="Add clothing items to your shopping bag before checking out."
          action={
            <PillAction href="/shop" variant="solid" size="md">
              Shop Clothing
            </PillAction>
          }
        />
      </div>
    );
  }

  // This branch blocks checkout when any line item is unavailable or exceeds live stock.
  if (cart.hasIssues || !cart.isValid) {
    return (
      <div className="grid gap-6">
        <PayHereNoticeBanner notice={paymentNotice} orderNo={paymentOrderNo} />
        <EmptyState
          icon={<AlertTriangle size={22} aria-hidden="true" />}
          title="Review your cart before checkout"
          description="One or more items in your bag are out of stock or exceed current inventory. Update your cart to continue."
          action={
            <PillAction href="/cart" variant="solid" size="md">
              Return to Cart
            </PillAction>
          }
        />
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PayHereNoticeBanner notice={paymentNotice} orderNo={paymentOrderNo} />

      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr] lg:items-start">
      {/* This form captures validated delivery details and Cash on Delivery selection. */}
      <form noValidate onSubmit={handleSubmit} className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Delivery Details</CardTitle>
            <p className="mt-1 text-sm text-muted">
              Enter where your Lumora clothing order should be delivered.
            </p>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Full name"
                name="name"
                autoComplete="name"
                required
                value={name}
                error={fieldErrors.name}
                onChange={(event) => {
                  setName(event.target.value);
                  clearFieldError("name");
                }}
                placeholder="Nadia Perera"
              />
            </div>

            <Input
              label="Email address"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              error={fieldErrors.email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearFieldError("email");
              }}
              placeholder="nadia@example.com"
            />

            <Input
              label="Phone number"
              name="phone"
              type="tel"
              autoComplete="tel"
              required
              value={phone}
              error={fieldErrors.phone}
              onChange={(event) => {
                setPhone(event.target.value);
                clearFieldError("phone");
              }}
              placeholder="+94 77 123 4567"
            />

            <div className="sm:col-span-2">
              <Input
                label="Delivery address"
                name="address"
                autoComplete="street-address"
                required
                value={address}
                error={fieldErrors.address}
                onChange={(event) => {
                  setAddress(event.target.value);
                  clearFieldError("address");
                }}
                placeholder="42 Galle Road, Colombo 03"
              />
            </div>

            <div className="sm:col-span-2">
              <Input
                label="City"
                name="city"
                autoComplete="address-level2"
                required
                value={city}
                error={fieldErrors.city}
                onChange={(event) => {
                  setCity(event.target.value);
                  clearFieldError("city");
                }}
                placeholder="Colombo"
              />
            </div>
          </CardContent>
        </Card>

        {/* This card allows COD selection and enables PayHere Hosted Checkout only when server config is active. */}
        <Card>
          <CardHeader>
            <CardTitle>Payment Method</CardTitle>
            <p className="mt-1 text-sm text-muted">
              No card numbers are collected or stored on Lumora.
            </p>
          </CardHeader>
          <CardContent className="grid gap-3">
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl p-4 transition ${
                paymentMethod === "COD"
                  ? "border-2 border-primary bg-background"
                  : "border border-border bg-surface/60 hover:border-accent"
              }`}
            >
              <input
                type="radio"
                name="paymentMethod"
                value="COD"
                checked={paymentMethod === "COD"}
                onChange={() => setPaymentMethod("COD")}
                className="mt-1 accent-primary"
              />
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Banknote size={16} aria-hidden="true" className="text-primary" />
                  <span className="text-sm font-semibold text-primary">Cash on Delivery (COD)</span>
                  <Badge variant="success">Available</Badge>
                </div>
                <p className="mt-1 text-xs leading-5 text-muted">
                  Pay in cash in whole Sri Lankan Rupees when your order is delivered.
                </p>
              </div>
            </label>

            {payhereEnabled ? (
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl p-4 transition ${
                  paymentMethod === "PAYHERE"
                    ? "border-2 border-primary bg-background"
                    : "border border-border bg-surface/60 hover:border-accent"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="PAYHERE"
                  checked={paymentMethod === "PAYHERE"}
                  onChange={() => setPaymentMethod("PAYHERE")}
                  className="mt-1 accent-primary"
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CreditCard size={16} aria-hidden="true" className="text-primary" />
                    <span className="text-sm font-semibold text-primary">PayHere (Card / Bank / Wallet)</span>
                    <Badge variant="accent">Hosted Checkout</Badge>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    Redirect securely to PayHere Hosted Checkout to pay in whole Sri Lankan Rupees.
                  </p>
                </div>
              </label>
            ) : (
              <div
                aria-disabled="true"
                className="flex items-start gap-3 rounded-xl border border-border bg-surface/60 p-4 opacity-70"
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="PAYHERE"
                  disabled
                  aria-label="PayHere (Card / Bank / Wallet)"
                  className="mt-1"
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CreditCard size={16} aria-hidden="true" className="text-muted" />
                    <span className="text-sm font-semibold text-muted">PayHere (Card / Bank / Wallet)</span>
                    <Badge variant="warning">Unavailable</Badge>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    PayHere sandbox keys are not configured yet — Cash on Delivery is available.
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {submitError ? (
          <div role="alert" className="rounded-xl border border-border bg-danger-bg px-4 py-3 text-sm text-danger">
            {submitError}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/cart" className="text-sm font-medium text-muted underline hover:text-accent">
            Back to cart
          </Link>
          <Button
            type="submit"
            size="lg"
            isLoading={submitting}
            disabled={submitting || loading}
            leadingIcon={<Lock size={15} aria-hidden="true" />}
          >
            {paymentMethod === "PAYHERE" && payhereEnabled
              ? `Continue to PayHere (${formatLkr(cart.totalLkr)})`
              : `Place COD Order (${formatLkr(cart.totalLkr)})`}
          </Button>
        </div>
      </form>

      {/* This sticky summary displays authoritative server-validated line items and whole-LKR totals. */}
      <aside aria-label="Checkout summary" className="lg:sticky lg:top-24">
        <Card>
          <CardHeader>
            <CardTitle>Order Summary</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ul className="grid gap-3">
              {cart.items.map((item) => (
                <li
                  key={item.variantId}
                  className="flex items-center gap-3 rounded-xl border border-border bg-background p-3"
                >
                  <div className="relative aspect-[3/4] w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-surface">
                    <SafeImage
                      src={item.image}
                      alt={item.name ?? "Clothing item"}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-primary">{item.name}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      Size {item.size} · Qty {item.quantity}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-primary">{formatLkr(item.lineTotalLkr)}</p>
                </li>
              ))}
            </ul>

            <dl className="grid gap-3 border-t border-border pt-4 text-sm text-muted">
              <div className="flex items-center justify-between">
                <dt>Subtotal ({cart.itemCount} items)</dt>
                <dd className="font-semibold text-primary">{formatLkr(cart.subtotalLkr)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt>Shipping</dt>
                <dd className="font-semibold text-success">Free ({formatLkr(0)})</dd>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3 text-base font-semibold text-primary">
                <dt>Total</dt>
                <dd>{formatLkr(cart.totalLkr)}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </aside>
      </div>
    </div>
  );
}
