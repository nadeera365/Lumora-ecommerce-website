"use client";

// This file implements compact URL-synced catalog filters, animated pills, and shared ProductGrid.
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { RotateCcw, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ProductGrid } from "@/components/common";
import type { ShopProduct } from "@/components/shop/ProductCard";
import { Button, Card, EmptyState, Input, Select } from "@/components/ui";

// This interface describes the catalog pagination fields returned by the product API.
interface CatalogResponse {
  items: ShopProduct[];
  page: number;
  limit: number;
  total: number;
}

// This constant lists the supported clothing categories for quick pills and dropdowns.
const categories = ["TSHIRTS", "SHIRTS", "DRESSES", "PANTS", "HOODIES", "OUTERWEAR"] as const;

// This constant lists the supported clothing sizes for filtering.
const sizes = ["XS", "S", "M", "L", "XL", "XXL"] as const;

// This client component keeps every catalog control reflected in the browser query string.
export function ShopCatalogClient({ initialParams = {} }: { initialParams?: Record<string, string | undefined> }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<ShopProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const query = searchParams.toString();

  // This memo merges server-provided initial search params with live URL query parameters.
  const params = useMemo(() => {
    const current = new URLSearchParams(query);
    for (const [key, value] of Object.entries(initialParams)) {
      if (value && !current.has(key)) current.set(key, value);
    }
    return current;
  }, [initialParams, query]);

  const requestQuery = params.toString();
  const page = Number(params.get("page") ?? "1");
  const activeCategory = params.get("category") ?? "";
  const activeGender = params.get("gender") ?? "";
  const activeSize = params.get("size") ?? "";
  const activeSearch = params.get("search") ?? "";

  // This array collects active filter chips for quick removal and reset.
  const activeFilters = useMemo(() => {
    const chips: Array<{ key: string; label: string }> = [];
    if (activeGender) chips.push({ key: "gender", label: `Gender: ${activeGender}` });
    if (activeCategory) chips.push({ key: "category", label: `Category: ${activeCategory}` });
    if (activeSize) chips.push({ key: "size", label: `Size: ${activeSize}` });
    if (activeSearch) chips.push({ key: "search", label: `Search: ${activeSearch}` });
    return chips;
  }, [activeCategory, activeGender, activeSearch, activeSize]);

  // This effect requests the exact public API contract whenever URL filters change.
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetch(`/api/products${requestQuery ? `?${requestQuery}` : ""}`)
      .then(async (response) => {
        // This parse guard avoids surfacing raw JSON syntax errors to shoppers.
        const body = await response.json().catch(() => null);
        if (!response.ok || !body?.success) throw new Error(body?.error?.message ?? "Unable to load clothing.");
        return body.data as CatalogResponse;
      })
      .then((data) => {
        if (active) {
          setItems(data.items);
          setTotal(data.total);
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setItems([]);
          setTotal(0);
          setError(
            requestError instanceof Error && !(requestError instanceof TypeError)
              ? requestError.message
              : "Unable to load clothing. Please try again.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestQuery]);

  // This handler updates query parameters and resets pagination after a filter change.
  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(query);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    router.push(`/shop${next.size ? `?${next.toString()}` : ""}`);
  };

  // This handler clears all active catalog filters and returns to the base /shop route.
  const resetFilters = () => {
    router.push("/shop");
  };

  return (
    <MotionConfig reducedMotion="user">
      <section className="grid gap-4">
        {/* This strip provides compact animated category pills with a shared-element highlight. */}
        <div role="group" aria-label="Quick category filters" className="flex flex-wrap items-center gap-1.5">
          {["", ...categories].map((categoryValue) => {
            const isSelected = activeCategory === categoryValue;
            const label = categoryValue || "All";
            return (
              <button
                key={label}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updateFilter("category", categoryValue)}
                className={`relative h-8 rounded-full border px-3.5 text-[11px] font-bold uppercase tracking-[0.14em] transition ${
                  isSelected
                    ? "border-primary text-primary-foreground"
                    : "border-border bg-surface text-muted hover:border-accent hover:text-primary"
                }`}
              >
                {isSelected ? (
                  <motion.span
                    layoutId="shop-category-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-primary"
                  />
                ) : null}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        {/* This compact filter card keeps the first row of clothing visible above the fold. */}
        <Card className="p-3.5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Select
              label="Gender"
              value={activeGender}
              onChange={(event) => updateFilter("gender", event.target.value)}
              placeholder="All genders"
              options={[
                { label: "Men", value: "MEN" },
                { label: "Women", value: "WOMEN" },
                { label: "Unisex", value: "UNISEX" },
              ]}
            />
            <Select
              label="Category"
              value={activeCategory}
              onChange={(event) => updateFilter("category", event.target.value)}
              placeholder="All categories"
              options={categories.map((value) => ({ label: value, value }))}
            />
            <Select
              label="Size"
              value={activeSize}
              onChange={(event) => updateFilter("size", event.target.value)}
              placeholder="All sizes"
              options={sizes.map((value) => ({ label: value, value }))}
            />
            <Input
              label="Search"
              value={activeSearch}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Search clothing"
            />
            <Select
              label="Sort by"
              value={params.get("sort") ?? "newest"}
              onChange={(event) => updateFilter("sort", event.target.value)}
              options={[
                { label: "Newest", value: "newest" },
                { label: "Price: low to high", value: "price_asc" },
                { label: "Price: high to low", value: "price_desc" },
              ]}
            />
          </div>
        </Card>

        {/* This bar lists removable active filter chips alongside a one-click Reset control. */}
        {activeFilters.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
            {activeFilters.map((chip) => (
              <Button
                key={chip.key}
                size="sm"
                variant="outline"
                onClick={() => updateFilter(chip.key, "")}
                className="h-7 px-3 text-xs font-medium text-primary"
              >
                <span>{chip.label}</span>
                <X size={12} aria-hidden="true" className="text-muted" />
              </Button>
            ))}
            <Button size="sm" variant="ghost" leadingIcon={<RotateCcw size={12} aria-hidden="true" />} onClick={resetFilters} className="h-7 px-3">
              Reset filters
            </Button>
          </div>
        ) : null}

        {/* This region transitions cleanly between skeletons, errors, empty state, and the shared ProductGrid. */}
        {error ? (
          <EmptyState title="Catalog unavailable" description={error} />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={loading ? "loading" : (requestQuery || "all")}
              initial={{ opacity: 0.5 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0.5 }}
              transition={{ duration: 0.2 }}
            >
              <ProductGrid
                products={items}
                loading={loading}
                skeletonCount={8}
                emptyFallback={
                  <EmptyState
                    title="No clothing found"
                    description="Try changing your filters or search terms."
                    action={
                      activeFilters.length > 0 ? (
                        <Button variant="outline" onClick={resetFilters}>
                          Reset filters
                        </Button>
                      ) : undefined
                    }
                  />
                }
              />
            </motion.div>
          </AnimatePresence>
        )}

        {/* This pagination bar updates the URL page parameter cleanly. */}
        {!loading && total > 0 ? (
          <nav aria-label="Catalog pages" className="flex items-center justify-center gap-4 pt-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => updateFilter("page", String(page - 1))}>
              Previous
            </Button>
            <span className="text-xs font-medium text-muted">
              Page {page} of {Math.max(1, Math.ceil(total / Number(params.get("limit") ?? "12")))}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= Math.ceil(total / Number(params.get("limit") ?? "12"))}
              onClick={() => updateFilter("page", String(page + 1))}
            >
              Next
            </Button>
          </nav>
        ) : null}
      </section>
    </MotionConfig>
  );
}
