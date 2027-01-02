// This route handles PayHere server-to-server payment notifications with strict md5sig verification and idempotent updates.
import { timingSafeEqual } from "node:crypto";
import { fail, ok } from "@/lib/api-response";
import { getPayHereConfig, PAYHERE_CURRENCY, verifyPayHereSignature } from "@/lib/payhere";
import { OrderServiceError, processPayHereNotification } from "@/server/orders";
import { MAX_PAYHERE_NOTIFY_BODY_BYTES, payHereNotifySchema } from "@/server/validations/payhere";

// This helper compares two ASCII/UTF-8 identifiers in constant time when their byte lengths match.
function safeEqualString(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, "utf8");
  const rightBuffer = Buffer.from(right, "utf8");
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}

// This handler verifies PayHere form webhooks without session cookies or same-origin restrictions.
export async function POST(request: Request) {
  // This guard fails closed with 503 when PayHere merchant configuration is not enabled.
  const config = getPayHereConfig();
  if (!config) {
    return fail("SERVICE_UNAVAILABLE", "Payment notification service is currently unavailable.", 503);
  }

  // This check requires PayHere's standard form-urlencoded webhook content type.
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/x-www-form-urlencoded")) {
    return fail("VALIDATION_ERROR", "Unsupported payment notification content type.", 400);
  }

  // This pre-check rejects oversized webhook payloads declared via Content-Length before buffering.
  const declaredLength = Number.parseInt(request.headers.get("content-length") ?? "", 10);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_PAYHERE_NOTIFY_BODY_BYTES) {
    return fail("PAYLOAD_TOO_LARGE", "Payment notification payload is too large.", 413);
  }

  try {
    // This read enforces an explicit raw byte ceiling before parsing form fields.
    const rawBuffer = Buffer.from(await request.arrayBuffer());
    if (rawBuffer.byteLength === 0) {
      return fail("VALIDATION_ERROR", "Payment notification payload is empty.", 400);
    }
    if (rawBuffer.byteLength > MAX_PAYHERE_NOTIFY_BODY_BYTES) {
      return fail("PAYLOAD_TOO_LARGE", "Payment notification payload is too large.", 413);
    }

    // This extraction reads only the six signed PayHere fields and ignores all unrelated or card metadata keys.
    const params = new URLSearchParams(rawBuffer.toString("utf8"));
    const parsed = payHereNotifySchema.safeParse({
      merchant_id: params.get("merchant_id") ?? "",
      order_id: params.get("order_id") ?? "",
      payhere_amount: params.get("payhere_amount") ?? "",
      payhere_currency: params.get("payhere_currency") ?? "",
      status_code: params.get("status_code") ?? "",
      md5sig: params.get("md5sig") ?? "",
    });

    if (!parsed.success) {
      return fail("VALIDATION_ERROR", "Invalid payment notification payload.", 400);
    }

    // This check ensures the notification targets Lumora's configured PayHere merchant account.
    if (!safeEqualString(parsed.data.merchant_id, config.merchantId)) {
      return fail("FORBIDDEN", "Invalid payment merchant.", 403);
    }

    // This check restricts payment settlement strictly to Sri Lankan Rupees (LKR).
    if (parsed.data.payhere_currency !== PAYHERE_CURRENCY) {
      return fail("VALIDATION_ERROR", "Unsupported payment currency.", 400);
    }

    // This check validates PayHere's md5sig in constant time before opening any database transaction.
    const signatureValid = verifyPayHereSignature({
      merchantId: parsed.data.merchant_id,
      orderId: parsed.data.order_id,
      payhereAmount: parsed.data.payhere_amount,
      payhereCurrency: parsed.data.payhere_currency,
      statusCode: parsed.data.status_code,
      md5sig: parsed.data.md5sig,
      merchantSecret: config.merchantSecret,
    });

    if (!signatureValid) {
      return fail("FORBIDDEN", "Invalid payment signature.", 403);
    }

    // This call reconciles amount, order status, and single-shot stock restoration atomically.
    const result = await processPayHereNotification(parsed.data);
    return ok({ received: true, orderNo: result.orderNo, outcome: result.outcome }, 200);
  } catch (error) {
    if (error instanceof OrderServiceError) {
      return fail(error.code, error.message, error.status);
    }
    return fail("INTERNAL_ERROR", "Unable to process payment notification.", 500);
  }
}
