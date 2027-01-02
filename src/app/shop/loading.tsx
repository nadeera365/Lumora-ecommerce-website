// This file renders the storefront catalog route loading skeleton while server data resolves.
import { Footer, Header } from "@/components/layout";
import { CatalogGridSkeleton } from "@/components/shop/LoadingSkeletons";

// This component wraps the shimmering catalog grid inside shared storefront chrome.
export default function ShopLoading() {
  return (
    <div className="min-h-screen bg-background text-muted">
      <Header />
      <main className="mx-auto grid max-w-[1240px] gap-8 px-6 py-12">
        <header aria-hidden="true" className="grid gap-3">
          <div className="lumora-shimmer h-4 w-32 rounded" />
          <div className="lumora-shimmer h-10 w-64 rounded-lg" />
          <div className="lumora-shimmer h-4 w-96 max-w-full rounded" />
        </header>
        <CatalogGridSkeleton count={6} />
      </main>
      <Footer />
    </div>
  );
}
