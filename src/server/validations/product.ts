// This file defines strict Zod contracts for catalog filters and admin product mutations.
import { Category, Gender, Size } from "@prisma/client";
import { z } from "zod";

// This schema validates and normalizes public catalog query values.
export const catalogQuerySchema = z.object({
  gender: z.nativeEnum(Gender).optional(),
  category: z.nativeEnum(Category).optional(),
  size: z.nativeEnum(Size).optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
  // These fields clamp oversized or malformed pagination instead of querying unbounded windows.
  page: z.coerce.number().int().catch(1).transform((value) => Math.max(1, value)).default(1),
  limit: z.coerce.number().int().catch(12).transform((value) => Math.min(50, Math.max(1, value))).default(12),
}).strict();

// This predicate allows only safe relative /images paths or https URLs for product images.
export function isSafeImageUrl(value: string): boolean {
  if (value.startsWith("/images/")) return !value.split(/[/\\]/).includes("..") && !value.includes("\\") && !/[\u0000-\u001f]/.test(value);
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

// This helper builds a safe field-level validation message from a Zod error.
export function describeZodError(prefix: string, error: z.ZodError): string {
  const issue = error.issues[0];
  return issue ? `${prefix}: ${issue.path.join(".") || "payload"} - ${issue.message}` : prefix;
}

// This schema validates a nonempty collection of unique size and SKU variants.
const variantsSchema = z.array(z.object({
  size: z.nativeEnum(Size),
  sku: z.string().trim().min(1).max(64),
  stock: z.number().int().min(0).max(100000),
}).strict()).min(1).superRefine((variants, context) => {
  // This loop rejects duplicate sizes and duplicate SKUs before persistence.
  const sizes = new Set<Size>();
  const skus = new Set<string>();
  variants.forEach((variant, index) => {
    if (sizes.has(variant.size)) context.addIssue({ code: z.ZodIssueCode.custom, path: [index, "size"], message: "Variant sizes must be unique." });
    if (skus.has(variant.sku)) context.addIssue({ code: z.ZodIssueCode.custom, path: [index, "sku"], message: "Variant SKUs must be unique." });
    sizes.add(variant.size);
    skus.add(variant.sku);
  });
});

// This schema validates complete admin product creation payloads.
export const createProductSchema = z.object({
  name: z.string().trim().min(1).max(160),
  slug: z.string().trim().min(1).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().min(1).max(5000),
  priceLkr: z.number().int().positive().max(10000000),
  category: z.nativeEnum(Category),
  gender: z.nativeEnum(Gender),
  images: z.array(z.string().trim().min(1).max(1000).refine(isSafeImageUrl, "Images must be /images/... paths or https URLs.")).min(1).max(10),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  variants: variantsSchema,
}).strict();

// This schema validates nonempty partial admin updates with shared field constraints.
export const updateProductSchema = createProductSchema.partial().strict().refine((payload) => Object.keys(payload).length > 0, {
  message: "At least one product field must be provided.",
});
