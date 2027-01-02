// This file provides server-only PayHere Hosted Checkout signing, configuration checks, and webhook signature verification.
import { createHash, timingSafeEqual } from "node:crypto";
import { payHereEnvSchema } from "@/server/validations/payhere";

// This constant defines the official PayHere sandbox Hosted Checkout endpoint.
const PAYHERE_SANDBOX_CHECKOUT_URL = "https://sandbox.payhere.lk/pay/checkout";

// This constant defines the official PayHere production Hosted Checkout endpoint.
const PAYHERE_LIVE_CHECKOUT_URL = "https://www.payhere.lk/pay/checkout";

// This constant restricts Lumora PayHere checkout currency strictly to Sri Lankan Rupees.
export const PAYHERE_CURRENCY = "LKR" as const;

// This type defines the supported PayHere environment modes.
export type PayHereMode = "sandbox" | "live";

// This interface holds validated server-side PayHere merchant configuration.
export interface PayHereConfig {
  merchantId: string;
  merchantSecret: string;
  mode: PayHereMode;
  appBaseUrl: string;
}

// This interface defines the inputs for generating a PayHere Hosted Checkout MD5 hash.
export interface PayHereCheckoutHashInput {
  merchantId: string;
  orderId: string;
  amountFormatted: string;
  currency: string;
  merchantSecret: string;
}

// This interface defines the inputs for verifying a PayHere server-to-server webhook signature.
export interface PayHereSignatureVerifyInput {
  merchantId: string;
  orderId: string;
  payhereAmount: string;
  payhereCurrency: string;
  statusCode: string;
  md5sig: string;
  merchantSecret: string;
}

// This interface defines the minimal order fields needed to build a signed PayHere redirect form payload.
export interface PayHereOrderSummary {
  orderNo: string;
  customerName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  totalLkr: number;
  items: ReadonlyArray<{ name: string; size: string; quantity: number }>;
}

// This interface defines the safe Hosted Checkout redirect payload returned to authenticated clients.
export interface PayHereCheckoutPayload {
  actionUrl: string;
  fields: {
    merchant_id: string;
    return_url: string;
    cancel_url: string;
    notify_url: string;
    order_id: string;
    items: string;
    currency: typeof PAYHERE_CURRENCY;
    amount: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    country: "Sri Lanka";
    hash: string;
  };
}

// This helper computes an uppercase hexadecimal MD5 digest for PayHere signature formulas.
function md5Upper(value: string): string {
  return createHash("md5").update(value, "utf8").digest("hex").toUpperCase();
}

// This helper validates that an app base URL uses http or https and strips any trailing slash.
function normalizeHttpBaseUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

// This helper reads and validates PayHere configuration from process.env without leaking secret values.
export function getPayHereConfig(): PayHereConfig | null {
  const parsed = payHereEnvSchema.safeParse(process.env);
  if (!parsed.success) return null;

  const { PAYHERE_MERCHANT_ID, PAYHERE_MERCHANT_SECRET, PAYHERE_MODE, NEXT_PUBLIC_APP_URL } = parsed.data;
  if (!PAYHERE_MERCHANT_ID || !PAYHERE_MERCHANT_SECRET || !NEXT_PUBLIC_APP_URL) return null;

  const appBaseUrl = normalizeHttpBaseUrl(NEXT_PUBLIC_APP_URL);
  if (!appBaseUrl) return null;

  return {
    merchantId: PAYHERE_MERCHANT_ID,
    merchantSecret: PAYHERE_MERCHANT_SECRET,
    mode: PAYHERE_MODE ?? "sandbox",
    appBaseUrl,
  };
}

// This function reports whether all required PayHere server settings are configured without exposing secrets.
export function isPayHereConfigured(): boolean {
  return getPayHereConfig() !== null;
}

// This function returns the PayHere Hosted Checkout URL for sandbox or live mode.
export function getPayHereCheckoutUrl(mode?: PayHereMode): string {
  const resolvedMode = mode ?? getPayHereConfig()?.mode ?? "sandbox";
  return resolvedMode === "live" ? PAYHERE_LIVE_CHECKOUT_URL : PAYHERE_SANDBOX_CHECKOUT_URL;
}

// This function formats a positive whole-LKR integer into PayHere's exact two-decimal amount string.
export function formatPayHereAmount(totalLkr: number): string {
  if (!Number.isSafeInteger(totalLkr) || totalLkr <= 0) {
    throw new Error("Order total must be a positive whole LKR integer.");
  }
  return totalLkr.toFixed(2);
}

// This function computes PayHere's checkout hash: UPPERCASE(MD5(merchant_id + order_id + amount + currency + UPPERCASE(MD5(secret)))).
export function generatePayHereCheckoutHash(input: PayHereCheckoutHashInput): string {
  const hashedSecret = md5Upper(input.merchantSecret);
  return md5Upper(
    `${input.merchantId}${input.orderId}${input.amountFormatted}${input.currency}${hashedSecret}`,
  );
}

// This function verifies PayHere's webhook md5sig using constant-time buffer comparison.
export function verifyPayHereSignature(input: PayHereSignatureVerifyInput): boolean {
  const receivedSig = input.md5sig.trim().toUpperCase();
  if (!/^[0-9A-F]{32}$/.test(receivedSig)) return false;

  const hashedSecret = md5Upper(input.merchantSecret);
  const expectedSig = md5Upper(
    `${input.merchantId}${input.orderId}${input.payhereAmount}${input.payhereCurrency}${input.statusCode}${hashedSecret}`,
  );

  const expectedBuffer = Buffer.from(expectedSig, "ascii");
  const receivedBuffer = Buffer.from(receivedSig, "ascii");
  if (expectedBuffer.length !== receivedBuffer.length) return false;

  return timingSafeEqual(expectedBuffer, receivedBuffer);
}

// This helper splits a customer full name into non-empty first_name and last_name fields for PayHere.
function splitCustomerName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] ?? "Customer";
  const lastName = parts.slice(1).join(" ") || firstName;
  return { firstName, lastName };
}

// This helper builds a bounded human-readable summary of purchased clothing items for Hosted Checkout.
function buildItemsSummary(order: PayHereOrderSummary): string {
  if (order.items.length === 0) return `Lumora Order ${order.orderNo}`;
  const summary = order.items
    .map((item) => `${item.name} (${item.size}) x${item.quantity}`)
    .join(", ");
  return summary.length > 200 ? `${summary.slice(0, 197)}...` : summary;
}

// This function builds a signed PayHere Hosted Checkout form payload without ever exposing PAYHERE_MERCHANT_SECRET.
export function buildPayHereCheckoutPayload(order: PayHereOrderSummary): PayHereCheckoutPayload {
  const config = getPayHereConfig();
  if (!config) {
    throw new Error("Online payment service is currently unavailable.");
  }

  const amount = formatPayHereAmount(order.totalLkr);
  const hash = generatePayHereCheckoutHash({
    merchantId: config.merchantId,
    orderId: order.orderNo,
    amountFormatted: amount,
    currency: PAYHERE_CURRENCY,
    merchantSecret: config.merchantSecret,
  });
  const { firstName, lastName } = splitCustomerName(order.customerName);
  const encodedOrderNo = encodeURIComponent(order.orderNo);

  return {
    actionUrl: getPayHereCheckoutUrl(config.mode),
    fields: {
      merchant_id: config.merchantId,
      return_url: `${config.appBaseUrl}/tracking?orderNo=${encodedOrderNo}&payment=return`,
      cancel_url: `${config.appBaseUrl}/checkout?payment=cancelled&orderNo=${encodedOrderNo}`,
      notify_url: `${config.appBaseUrl}/api/payments/payhere/notify`,
      order_id: order.orderNo,
      items: buildItemsSummary(order),
      currency: PAYHERE_CURRENCY,
      amount,
      first_name: firstName,
      last_name: lastName,
      email: order.email,
      phone: order.phone,
      address: order.address,
      city: order.city,
      country: "Sri Lanka",
      hash,
    },
  };
}
