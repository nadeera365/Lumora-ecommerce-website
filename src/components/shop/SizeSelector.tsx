// This file provides accessible size choice and stock feedback for product detail.
import { Badge, Button } from "@/components/ui";

// This type describes an active product size and its server-owned stock count.
export interface SizeVariant {
  id: string;
  size: string;
  stock: number;
  priceLkr: number;
}

// This component selects an in-stock size and exposes low inventory to shoppers.
export function SizeSelector({ variants, selectedSize, onSelect }: { variants: SizeVariant[]; selectedSize: string; onSelect: (size: string) => void }) {
  // This constant orders buttons consistently across all product pages.
  const sizes = ["XS", "S", "M", "L", "XL", "XXL"];
  return <fieldset className="grid gap-3"><legend className="text-sm font-semibold">Select a size</legend><div className="flex flex-wrap gap-2">{sizes.map((size) => {
    const variant = variants.find((item) => item.size === size);
    const unavailable = !variant || variant.stock === 0;
    return <div key={size} className="grid justify-items-center gap-1"><Button type="button" size="sm" variant={selectedSize === size ? "primary" : "outline"} disabled={unavailable} aria-pressed={selectedSize === size} aria-label={`${size}${unavailable ? " out of stock" : ""}`} onClick={() => onSelect(size)}>{size}</Button>{variant && variant.stock > 0 && variant.stock <= 5 ? <Badge variant="warning">Low stock</Badge> : null}</div>;
  })}</div></fieldset>;
}
