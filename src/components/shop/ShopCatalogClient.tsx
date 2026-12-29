"use client";

// This file implements URL-synced catalog filters, requests, results, and pagination.
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, EmptyState, Input, Select } from "@/components/ui";
import { ProductCard, type ShopProduct } from "./ProductCard";

// This interface describes the catalog pagination fields returned by the product API.
interface CatalogResponse { items: ShopProduct[]; page: number; limit: number; total: number }
const categories = ["TSHIRTS", "SHIRTS", "DRESSES", "PANTS", "HOODIES", "OUTERWEAR"];
const sizes = ["XS", "S", "M", "L", "XL", "XXL"];

// This client component keeps every catalog control reflected in the browser query string.
export function ShopCatalogClient({ initialParams = {} }: { initialParams?: Record<string, string | undefined> }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<ShopProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const query = searchParams.toString();
  const params = useMemo(() => {
    const current = new URLSearchParams(query);
    for (const [key, value] of Object.entries(initialParams)) if (value && !current.has(key)) current.set(key, value);
    return current;
  }, [initialParams, query]);
  const requestQuery = params.toString();
  const page = Number(params.get("page") ?? "1");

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
      .then((data) => { if (active) { setItems(data.items); setTotal(data.total); } })
      .catch((requestError: unknown) => { if (active) { setItems([]); setTotal(0); setError(requestError instanceof Error && !(requestError instanceof TypeError) ? requestError.message : "Unable to load clothing. Please try again."); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestQuery]);

  // This handler updates query parameters and resets pagination after a filter change.
  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(query);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== "page") next.delete("page");
    router.push(`/shop${next.size ? `?${next.toString()}` : ""}`);
  };
  return <section className="grid gap-8">
    <div className="grid gap-4 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-2 lg:grid-cols-3">
      <Select label="Gender" value={params.get("gender") ?? ""} onChange={(event) => updateFilter("gender", event.target.value)} placeholder="All genders" options={[{ label: "Men", value: "MEN" }, { label: "Women", value: "WOMEN" }, { label: "Unisex", value: "UNISEX" }]} />
      <Select label="Category" value={params.get("category") ?? ""} onChange={(event) => updateFilter("category", event.target.value)} placeholder="All categories" options={categories.map((value) => ({ label: value, value }))} />
      <Select label="Size" value={params.get("size") ?? ""} onChange={(event) => updateFilter("size", event.target.value)} placeholder="All sizes" options={sizes.map((value) => ({ label: value, value }))} />
      <Input label="Search" value={params.get("search") ?? ""} onChange={(event) => updateFilter("search", event.target.value)} placeholder="Search clothing" />
      <Select label="Sort by" value={params.get("sort") ?? "newest"} onChange={(event) => updateFilter("sort", event.target.value)} options={[{ label: "Newest", value: "newest" }, { label: "Price: low to high", value: "price_asc" }, { label: "Price: high to low", value: "price_desc" }]} />
    </div>
    {loading ? <p role="status" className="py-12 text-center text-muted">Loading clothing…</p> : error ? <EmptyState title="Catalog unavailable" description={error} /> : items.length === 0 ? <EmptyState title="No clothing found" description="Try changing your filters or search terms." /> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((product) => <ProductCard key={product.id} product={product} />)}</div>}
    {!loading && total > 0 ? <nav aria-label="Catalog pages" className="flex items-center justify-center gap-4"><Button variant="outline" disabled={page <= 1} onClick={() => updateFilter("page", String(page - 1))}>Previous</Button><span className="text-sm text-muted">Page {page} of {Math.max(1, Math.ceil(total / Number(params.get("limit") ?? "12")))}</span><Button variant="outline" disabled={page >= Math.ceil(total / Number(params.get("limit") ?? "12"))} onClick={() => updateFilter("page", String(page + 1))}>Next</Button></nav> : null}
  </section>;
}
