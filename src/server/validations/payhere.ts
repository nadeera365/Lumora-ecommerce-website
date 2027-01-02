// This file defines strict Zod schemas for PayHere environment configuration and webhook form payloads.
import { z } from "zod";

// This constant caps the raw PayHere webhook request body size to 16 KB.
export const MAX_PAYHERE_NOTIFY_BODY_BYTES = 16 * 1024;

// This constant lists the official PayHere payment notification status codes.
export const PAYHERE_STATUS_CODES = ["2", "0", "-1", "-2", "-3"] as const;

// This helper normalizes empty or whitespace-only env strings to undefined so optional features stay cleanly disabled.
const blankToUndefined = (value: unknown): unknown => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
};

// This schema validates optional PayHere merchant and application URL variables without blocking COD-only setups.
export const payHereEnvSchema = z.object({
  PAYHERE_MERCHANT_ID: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  PAYHERE_MERCHANT_SECRET: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  PAYHERE_MODE: z.preprocess(blankToUndefined, z.enum(["sandbox", "live"]).optional()),
  NEXT_PUBLIC_APP_URL: z.preprocess(blankToUndefined, z.string().url().optional()),
});

// This schema validates only the minimal signed PayHere webhook fields and never extracts payment card fields.
export const payHereNotifySchema = z.object({
  merchant_id: z.string().trim().min(1, "Merchant identifier is required.").max(64),
  order_id: z
    .string()
    .trim()
    .min(4, "Order identifier is required.")
    .max(40)
    .regex(/^[A-Z0-9-]+$/i, "Order identifier format is invalid."),
  payhere_amount: z
    .string()
    .trim()
    .min(4, "Payment amount is required.")
    .max(24)
    .regex(/^\d+\.\d{2}$/, "Payment amount must have two decimal places."),
  payhere_currency: z.string().trim().min(3, "Payment currency is required.").max(10),
  status_code: z.enum(PAYHERE_STATUS_CODES),
  md5sig: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{32}$/, "Payment signature format is invalid."),
});

// This type captures one validated PayHere notification status code.
export type PayHereStatusCode = (typeof PAYHERE_STATUS_CODES)[number];

// This type captures the validated fields extracted from a PayHere server-to-server webhook.
export type PayHereNotifyInput = z.infer<typeof payHereNotifySchema>;
