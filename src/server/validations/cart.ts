// This file defines strict Zod schemas for cart mutations and server-side stock validation.
import { z } from "zod";

// This constant caps the maximum quantity allowed for one cart line item.
export const MAX_CART_ITEM_QUANTITY = 99;

// This constant caps the maximum distinct line items allowed in a single cart request.
export const MAX_CART_LINE_ITEMS = 50;

// This schema validates non-empty variant identifiers without whitespace or unsafe characters.
export const variantIdSchema = z
  .string()
  .trim()
  .min(1, "Variant identifier is required.")
  .max(64, "Variant identifier is too long.")
  .regex(/^[a-zA-Z0-9_-]+$/, "Variant identifier format is invalid.");

// This schema validates one cart line item and rejects client-supplied price or total fields.
export const cartItemInputSchema = z
  .object({
    variantId: variantIdSchema,
    quantity: z.number().int("Quantity must be a whole number.").min(1, "Quantity must be at least 1.").max(MAX_CART_ITEM_QUANTITY, `Quantity cannot exceed ${MAX_CART_ITEM_QUANTITY}.`),
  })
  .strict();

// This schema validates a full cart validation payload with bounded unique line items.
export const cartValidateSchema = z
  .object({
    items: z
      .array(cartItemInputSchema)
      .max(MAX_CART_LINE_ITEMS, `Cart cannot contain more than ${MAX_CART_LINE_ITEMS} items.`)
      .superRefine((items, context) => {
        // This loop rejects duplicate variant identifiers so stock checks remain unambiguous.
        const seen = new Set<string>();
        items.forEach((item, index) => {
          if (seen.has(item.variantId)) {
            context.addIssue({
              code: z.ZodIssueCode.custom,
              path: [index, "variantId"],
              message: "Duplicate variantId entries are not allowed.",
            });
          }
          seen.add(item.variantId);
        });
      }),
  })
  .strict();

// This type represents one validated cart line item input.
export type CartItemInput = z.infer<typeof cartItemInputSchema>;

// This helper formats a safe user-facing validation error without leaking internal details.
export function describeCartZodError(prefix: string, error: z.ZodError): string {
  const issue = error.issues[0];
  return issue ? `${prefix}: ${issue.path.join(".") || "payload"} - ${issue.message}` : prefix;
}
