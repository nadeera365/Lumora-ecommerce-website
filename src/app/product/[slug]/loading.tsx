// This file renders the product detail route loading skeleton while PostgreSQL data resolves.
import { Footer, Header } from "@/components/layout";
import { ProductDetailSkeleton } from "@/components/shop/LoadingSkeletons";

// This component wraps the shimmering product detail placeholder inside storefront chrome.
export default function ProductDetailLoading() {
  return (
    <div className="min-h-screen bg-background text-muted">
      <Header />
      <main className="mx-auto max-w-[1240px] px-6 py-12">
        <ProductDetailSkeleton />
      </main>
      <Footer />
    </div>
  );
}
