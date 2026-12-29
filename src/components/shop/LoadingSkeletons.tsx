// This file provides Theme 1 shimmer loading skeletons matched identically to ProductCard and PDP.
import { Card } from "@/components/ui";

// This component mirrors ProductCard height and padding to eliminate layout shift on load.
export function ProductCardSkeleton() {
  return (
    <Card aria-hidden="true" className="flex h-full flex-col overflow-hidden">
      <div className="lumora-shimmer aspect-[4/5] max-h-[230px] w-full sm:max-h-[245px]" />
      <div className="space-y-1.5 p-2.5 sm:p-3">
        <div className="flex gap-1.5">
          <div className="lumora-shimmer h-4 w-14 rounded-full" />
          <div className="lumora-shimmer h-4 w-12 rounded-full" />
        </div>
        <div className="lumora-shimmer h-4 w-4/5 rounded" />
        <div className="lumora-shimmer h-4 w-1/3 rounded" />
        <div className="flex gap-1 pt-1">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="lumora-shimmer h-6 w-7 rounded-full" />
          ))}
        </div>
      </div>
    </Card>
  );
}

// This component renders a 4-column responsive grid of shimmering product cards during loading.
export function CatalogGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading clothing catalog"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
    >
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}

// This component renders a two-column shimmering product detail placeholder.
export function ProductDetailSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading product details"
      className="grid gap-8 lg:grid-cols-2"
    >
      {/* This column mimics the primary product image and thumbnail row. */}
      <div className="grid gap-3" aria-hidden="true">
        <div className="lumora-shimmer aspect-[3/4] w-full rounded-2xl border border-border" />
        <div className="flex gap-2.5">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="lumora-shimmer aspect-[3/4] w-16 rounded-xl border border-border" />
          ))}
        </div>
      </div>

      {/* This column mimics badges, heading, price, size selector, and CTA. */}
      <div className="grid content-start gap-5" aria-hidden="true">
        <div className="flex gap-2">
          <div className="lumora-shimmer h-5 w-16 rounded-full" />
          <div className="lumora-shimmer h-5 w-14 rounded-full" />
          <div className="lumora-shimmer h-5 w-16 rounded-full" />
        </div>
        <div className="grid gap-2">
          <div className="lumora-shimmer h-8 w-3/4 rounded-lg" />
          <div className="lumora-shimmer h-6 w-1/3 rounded-lg" />
        </div>
        <div className="grid gap-2">
          <div className="lumora-shimmer h-4 w-full rounded" />
          <div className="lumora-shimmer h-4 w-5/6 rounded" />
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="lumora-shimmer h-9 w-12 rounded-full" />
          ))}
        </div>
        <div className="lumora-shimmer h-11 w-full rounded-full" />
      </div>
    </div>
  );
}
