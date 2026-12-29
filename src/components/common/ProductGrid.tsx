"use client";

// This file renders a unified responsive 4-column product grid with skeleton loading support.
import type { ReactNode } from "react";
import { StaggerGroup, StaggerItem } from "@/components/motion/MotionPrimitives";
import { ProductCardSkeleton } from "@/components/shop/LoadingSkeletons";
import { ProductCard, type ShopProduct } from "@/components/shop/ProductCard";

// This interface defines product list, loading state, stagger animation, and empty fallback props.
export interface ProductGridProps {
  products: ShopProduct[];
  loading?: boolean;
  skeletonCount?: number;
  stagger?: boolean;
  emptyFallback?: ReactNode;
  className?: string;
}

// This constant defines the compact balanced 2/3/4-column grid shared by Home and /shop.
export const PRODUCT_GRID_CLASSES = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4";

// This component renders consistent product cards or matching skeletons without duplicating grid markup.
export function ProductGrid({
  products,
  loading = false,
  skeletonCount = 8,
  stagger = false,
  emptyFallback = null,
  className = "",
}: ProductGridProps) {
  if (loading) {
    return (
      <div
        role="status"
        aria-label="Loading clothing catalog"
        className={`${PRODUCT_GRID_CLASSES} ${className}`}
      >
        {Array.from({ length: skeletonCount }, (_, index) => (
          <ProductCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (products.length === 0) {
    return <>{emptyFallback}</>;
  }

  if (stagger) {
    return (
      <StaggerGroup className={`${PRODUCT_GRID_CLASSES} ${className}`}>
        {products.map((product) => (
          <StaggerItem key={product.id}>
            <ProductCard product={product} />
          </StaggerItem>
        ))}
      </StaggerGroup>
    );
  }

  return (
    <div className={`${PRODUCT_GRID_CLASSES} ${className}`}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
