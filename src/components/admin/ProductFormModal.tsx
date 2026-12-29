"use client";

// This file provides validated create and edit forms for admin clothing products.
import { useEffect, useState, type FormEvent } from "react";
import { Button, Input, Modal, Select } from "@/components/ui";

// This interface describes product and variant fields returned by the admin API.
export interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  gender: string;
  image: string;
  images: string[];
  priceLkr: number;
  isFeatured: boolean;
  isActive: boolean;
  variants: { id?: string; size: string; sku: string; stock: number; priceLkr?: number; isActive?: boolean }[];
}
type VariantDraft = { size: string; sku: string; stock: string };
const sizeOptions = ["XS", "S", "M", "L", "XL", "XXL"];
const categoryOptions = ["TSHIRTS", "SHIRTS", "DRESSES", "PANTS", "HOODIES", "OUTERWEAR"].map((value) => ({ label: value, value }));
const genderOptions = ["MEN", "WOMEN", "UNISEX"].map((value) => ({ label: value, value }));

// This helper derives a URL-safe slug from the product name.
function slugFromName(name: string): string {
  return name.toLowerCase().trim().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 180);
}

// This helper accepts only safe relative /images paths or https URLs for product images.
function isSafeImage(value: string): boolean {
  if (value.startsWith("/images/")) return !value.split(/[/\\]/).includes("..") && !value.includes("\\");
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

// This component validates product fields and sends the exact admin API payload.
export function ProductFormModal({ open, product, onClose, onSaved }: { open: boolean; product?: AdminProduct | null; onClose: () => void; onSaved: () => void }) {
  const editing = Boolean(product);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [priceLkr, setPriceLkr] = useState("");
  const [category, setCategory] = useState("TSHIRTS");
  const [gender, setGender] = useState("UNISEX");
  const [imagesText, setImagesText] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // This effect resets the editable draft whenever a modal opens for a record.
  useEffect(() => {
    if (!open) return;
    setName(product?.name ?? ""); setSlug(product?.slug ?? ""); setSlugEdited(Boolean(product));
    setDescription(product?.description ?? ""); setPriceLkr(product ? String(product.priceLkr) : "");
    setCategory(product?.category ?? "TSHIRTS"); setGender(product?.gender ?? "UNISEX");
    setImagesText((product?.images?.length ? product.images : product?.image ? [product.image] : []).join("\n"));
    setIsFeatured(product?.isFeatured ?? false); setIsActive(product?.isActive ?? true);
    setVariants(product?.variants.filter((variant) => variant.isActive !== false).map((variant) => ({ size: variant.size, sku: variant.sku, stock: String(variant.stock) })) ?? []);
    setError("");
  }, [open, product]);

  // This handler keeps a generated slug in sync until the administrator edits it.
  const updateName = (value: string) => { setName(value); if (!slugEdited) setSlug(slugFromName(value)); };
  // This handler adds a unique size row with a predictable editable SKU.
  const addVariant = () => {
    const nextSize = sizeOptions.find((size) => !variants.some((variant) => variant.size === size));
    if (!nextSize) { setError("All sizes have already been added."); return; }
    setVariants((current) => [...current, { size: nextSize, sku: `${slug || slugFromName(name) || "product"}-${nextSize}`.toUpperCase(), stock: "0" }]);
    setError("");
  };

  // This handler validates local constraints before posting or putting the product.
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const price = Number(priceLkr);
    const images = imagesText.split(/[\n,]+/).map((image) => image.trim()).filter(Boolean);
    if (!Number.isInteger(price) || price <= 0) { setError("Price must be a positive whole LKR amount."); return; }
    if (!images.length) { setError("Add at least one product image path or URL."); return; }
    if (!images.every(isSafeImage)) { setError("Images must be /images/... paths (no '..') or https URLs."); return; }
    if (submitting) return;
    if (!variants.length) { setError("Add at least one size variant."); return; }
    if (new Set(variants.map((variant) => variant.size)).size !== variants.length) { setError("Each size can only be added once."); return; }
    if (variants.some((variant) => !Number.isInteger(Number(variant.stock)) || Number(variant.stock) < 0 || !variant.sku.trim())) { setError("Each size needs a SKU and a non-negative whole stock count."); return; }
    const payload = { name: name.trim(), slug: slug.trim(), description: description.trim(), priceLkr: price, category, gender, images, isFeatured, isActive, variants: variants.map((variant) => ({ size: variant.size, sku: variant.sku.trim(), stock: Number(variant.stock) })) };
    setSubmitting(true); setError("");
    try {
      const response = await fetch(editing ? `/api/admin/products/${product?.id}` : "/api/admin/products", { method: editing ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const body = response.status === 204 ? null : await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error?.message ?? "Unable to save product.");
      onSaved(); onClose();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Unable to save product."); }
    finally { setSubmitting(false); }
  };

  return <Modal open={open} onClose={onClose} title={editing ? "Edit product" : "Add product"} description="Manage product details, images, and size inventory.">
    <form noValidate onSubmit={submit} className="grid max-h-[70vh] gap-4 overflow-y-auto pr-1">
      <Input label="Product name" value={name} onChange={(event) => updateName(event.target.value)} required maxLength={160} />
      <Input label="Slug" value={slug} onChange={(event) => { setSlug(event.target.value); setSlugEdited(true); }} required maxLength={180} />
      <label className="grid gap-2 text-sm font-semibold text-muted">Description<textarea className="min-h-24 rounded-xl border border-border bg-surface p-3 text-sm" value={description} onChange={(event) => setDescription(event.target.value)} required maxLength={5000} /></label>
      <Input label="Price (whole LKR)" type="number" min="1" step="1" value={priceLkr} onChange={(event) => setPriceLkr(event.target.value)} required />
      <Select label="Category" value={category} onChange={(event) => setCategory(event.target.value)} options={categoryOptions} />
      <Select label="Gender" value={gender} onChange={(event) => setGender(event.target.value)} options={genderOptions} />
      <Input label="Images (comma or newline separated)" value={imagesText} onChange={(event) => setImagesText(event.target.value)} placeholder="/images/products/item.jpg" required />
      <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={isFeatured} onChange={(event) => setIsFeatured(event.target.checked)} /> Featured product</label>
      <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} /> Active product</label>
      <fieldset className="grid gap-3"><legend className="font-semibold">Size variants</legend>{variants.map((variant, index) => <div key={`${variant.size}-${index}`} className="grid gap-2 rounded-xl border border-border bg-background p-3 sm:grid-cols-[1fr_1.5fr_1fr_auto]"><Select label="Size" value={variant.size} options={sizeOptions.map((size) => ({ label: size, value: size }))} onChange={(event) => { const nextSize = event.target.value; if (variants.some((row, rowIndex) => rowIndex !== index && row.size === nextSize)) { setError("Each size can only be added once."); return; } setVariants((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, size: nextSize } : row)); setError(""); }} /><Input label="SKU" value={variant.sku} onChange={(event) => setVariants((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, sku: event.target.value } : row))} required /><Input label="Stock" type="number" min="0" step="1" value={variant.stock} onChange={(event) => setVariants((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, stock: event.target.value } : row))} required /><Button type="button" size="sm" variant="danger" aria-label={`Remove ${variant.size} size`} onClick={() => setVariants((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}>Remove</Button></div>)}<Button type="button" variant="outline" onClick={addVariant}>Add size variant</Button></fieldset>
      {error ? <p role="alert" className="rounded-xl border border-danger bg-danger-bg p-3 text-sm text-danger">{error}</p> : null}
      <Button type="submit" isLoading={submitting}>{editing ? "Save changes" : "Create product"}</Button>
    </form>
  </Modal>;
}
