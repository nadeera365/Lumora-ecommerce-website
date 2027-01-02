"use client";

// This file provides accessible size choice with an animated active ring and low-stock feedback.
import { MotionConfig, motion } from "framer-motion";
import { useId } from "react";
import { Badge, Button } from "@/components/ui";

// This type describes an active product size and its server-owned stock count.
export interface SizeVariant {
  id: string;
  size: string;
  stock: number;
  priceLkr: number;
}

// This constant orders size buttons consistently across all product pages.
const SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;

// This component selects an in-stock size and exposes low inventory to shoppers.
export function SizeSelector({
  variants,
  selectedSize,
  onSelect,
}: {
  variants: SizeVariant[];
  selectedSize: string;
  onSelect: (size: string) => void;
}) {
  const ringId = useId();

  return (
    <MotionConfig reducedMotion="user">
      <fieldset className="grid gap-3">
        <legend className="text-sm font-semibold text-primary">Select a size</legend>
        <div className="flex flex-wrap gap-2.5">
          {SIZES.map((size) => {
            const variant = variants.find((item) => item.size === size);
            const unavailable = !variant || variant.stock === 0;
            const isSelected = selectedSize === size;

            return (
              <div key={size} className="grid justify-items-center gap-1">
                <div className="relative p-0.5">
                  {isSelected ? (
                    <motion.span
                      layoutId={`size-ring-${ringId}`}
                      transition={{ type: "spring", stiffness: 420, damping: 28 }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-accent ring-offset-2 ring-offset-background"
                    />
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant={isSelected ? "primary" : "outline"}
                    disabled={unavailable}
                    aria-pressed={isSelected}
                    aria-label={`${size}${unavailable ? " out of stock" : ""}`}
                    onClick={() => onSelect(size)}
                  >
                    {size}
                  </Button>
                </div>
                {variant && variant.stock > 0 && variant.stock <= 5 ? (
                  <Badge variant="warning">Low stock</Badge>
                ) : null}
              </div>
            );
          })}
        </div>
      </fieldset>
    </MotionConfig>
  );
}
