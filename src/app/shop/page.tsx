// This file renders the compact filtered clothing catalog inside shared storefront chrome.
import { SectionHeading } from "@/components/common";
import { Footer, Header } from "@/components/layout";
import { ShopCatalogClient } from "@/components/shop/ShopCatalogClient";

// This type supports Next.js asynchronous search parameter page props.
type ShopPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// This server page safely normalizes initial URL parameters before client hydration.
export default async function ShopPage({ searchParams }: ShopPageProps) {
  // This block retains only the first string value for each supported filter key.
  const rawParams = await searchParams;
  const initialParams = Object.fromEntries(
    Object.entries(rawParams).flatMap(([key, value]) =>
      typeof value === "string" && ["gender", "category", "size", "search", "sort", "page", "limit"].includes(key)
        ? [[key, value]]
        : [],
    ),
  );

  return (
    <div className="min-h-screen bg-background text-muted">
      <Header />
      <main className="mx-auto grid max-w-7xl gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Lumora collection"
          title="Shop clothing"
          subtitle="Browse considered everyday clothing across styles, genders, and sizes."
          titleAs="h1"
          align="split"
        />
        <ShopCatalogClient initialParams={initialParams} />
      </main>
      <Footer />
    </div>
  );
}
