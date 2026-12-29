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
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
}).strict();

// This schema validates a nonempty collection of unique size and SKU variants.
const variantsSchema = z.array(z.object({
  size: z.nativeEnum(Size),
  sku: z.string().trim().min(1).max(64),
  stock: z.number().int().min(0),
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
  priceLkr: z.number().int().positive(),
  category: z.nativeEnum(Category),
  gender: z.nativeEnum(Gender),
  images: z.array(z.string().trim().min(1).max(1000)).min(1),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  variants: variantsSchema,
}).strict();

// This schema validates nonempty partial admin updates with shared field constraints.
export const updateProductSchema = createProductSchema.partial().strict().refine((payload) => Object.keys(payload).length > 0, {
  message: "At least one product field must be provided.",
});
