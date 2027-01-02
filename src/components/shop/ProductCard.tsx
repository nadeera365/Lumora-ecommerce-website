"use client";

// This file renders a compact clothing product card composing UI primitives with Quick View.
import { Eye } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Card } from "@/components/ui";
import { formatLkr } from "@/lib/currency";
import { QuickViewModal } from "./QuickViewModal";
import { SafeImage } from "./SafeImage";

// This type captures the public catalog fields needed to render a product card.
export interface ShopProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  gender: string;
  image: string;
  images?: string[];
  priceLkr: number;
  variants: { id?: string; size: string; stock: number; priceLkr?: number }[];
}

// This constant enforces consistent clothing size order across cards.
const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL"] as const;

// This component renders a laptop-friendly product card with hover crossfade and Quick View.
export function ProductCard({ product }: { product: ShopProduct }) {
  const [isQuickViewOpen, setIsQuickViewOpen] = useState(false);

  // This block selects primary and optional secondary hover images cleanly.
  const primaryImage = product.images?.[0] ?? product.image;
  const secondaryImage = product.images?.[1] && product.images[1] !== primaryImage ? product.images[1] : null;
  const sizes = SIZE_ORDER.map((size) => product.variants.find((variant) => variant.size === size));

  return (
    <>
      <Card className="group flex h-full flex-col overflow-hidden transition hover:border-accent">
        {/* This compact portrait frame fits four cards across a laptop viewport cleanly. */}
        <div className="relative aspect-[4/5] max-h-[230px] w-full overflow-hidden bg-background sm:max-h-[245px]">
          <Link href={`/product/${product.slug}`} aria-label={`View ${product.name}`} className="relative block h-full w-full overflow-hidden">
            <SafeImage
              src={primaryImage}
              alt={product.name}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className={`object-cover object-top transition-all duration-700 ease-out group-hover:scale-105 ${
                secondaryImage ? "group-hover:opacity-0" : ""
              }`}
            />
            {secondaryImage ? (
              <SafeImage
                src={secondaryImage}
                alt={`${product.name} alternate view`}
                fill
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                className="object-cover object-top opacity-0 transition-all duration-700 ease-out group-hover:scale-105 group-hover:opacity-100"
              />
            ) : null}
          </Link>

          {/* This Quick View button stays accessible on touch screens and slides up on desktop hover. */}
          <div className="pointer-events-none absolute inset-x-2 bottom-2 flex justify-center sm:translate-y-2 sm:opacity-0 sm:transition-all sm:duration-300 sm:group-hover:translate-y-0 sm:group-hover:opacity-100 sm:focus-within:translate-y-0 sm:focus-within:opacity-100">
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={<Eye size={13} aria-hidden="true" />}
              onClick={() => setIsQuickViewOpen(true)}
              className="pointer-events-auto h-8 bg-surface/95 px-3 text-[11px] uppercase tracking-[0.12em] text-primary shadow-sm backdrop-blur-sm hover:border-accent hover:bg-primary hover:text-primary-foreground"
            >
              Quick View
            </Button>
          </div>
        </div>

        {/* This compact body displays metadata badges, clamped title, whole-LKR price, and sizes. */}
        <div className="flex flex-1 flex-col justify-between space-y-1.5 p-2.5 sm:p-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="accent" className="px-2 py-0.5 text-[10px]">
                {product.category}
              </Badge>
              <Badge className="px-2 py-0.5 text-[10px]">{product.gender}</Badge>
            </div>

            <h3 className="line-clamp-1 font-sans text-sm font-semibold text-primary">
              <Link href={`/product/${product.slug}`} className="transition hover:text-accent">
                {product.name}
              </Link>
            </h3>

            <p className="text-sm font-semibold text-primary">{formatLkr(product.priceLkr)}</p>
          </div>

          <div className="flex flex-wrap gap-1 pt-1" aria-label="Available sizes">
            {sizes.map((variant, index) => {
              const sizeLabel = SIZE_ORDER[index];
              const available = Boolean(variant && variant.stock > 0);
              return (
                <span
                  key={sizeLabel}
                  className={`inline-flex h-6 items-center rounded-full border border-border px-1.5 text-[11px] font-medium ${
                    available ? "bg-background text-primary" : "bg-surface text-muted line-through opacity-45"
                  }`}
                  aria-label={`${sizeLabel}${available ? " available" : " out of stock"}`}
                >
                  {sizeLabel}
                </span>
              );
            })}
          </div>
        </div>
      </Card>

      <QuickViewModal
        product={product}
        open={isQuickViewOpen}
        onClose={() => setIsQuickViewOpen(false)}
      />
    </>
  );
}
