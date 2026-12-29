// This file renders the public filtered clothing catalog inside shared storefront chrome.
import { Header, Footer } from "@/components/layout";
import { ShopCatalogClient } from "@/components/shop/ShopCatalogClient";

// This type supports Next.js asynchronous search parameter page props.
type ShopPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// This server page safely normalizes initial URL parameters before client hydration.
export default async function ShopPage({ searchParams }: ShopPageProps) {
  // This block retains only the first string value for each supported filter key.
  const rawParams = await searchParams;
  const initialParams = Object.fromEntries(Object.entries(rawParams).flatMap(([key, value]) => typeof value === "string" && ["gender", "category", "size", "search", "sort", "page", "limit"].includes(key) ? [[key, value]] : []));
  return <div className="min-h-screen bg-background text-muted"><Header /><main className="mx-auto grid max-w-[1240px] gap-8 px-6 py-12"><header><p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">Lumora collection</p><h1 className="mt-2 font-serif text-4xl font-semibold">Shop clothing</h1><p className="mt-3 max-w-2xl text-muted">Browse considered everyday clothing across styles, genders, and sizes.</p></header><ShopCatalogClient initialParams={initialParams} /></main><Footer /></div>;
}
