// This file renders the branded Theme 1 404 recovery page for missing storefront routes.
import { Compass } from "lucide-react";
import { PillAction } from "@/components/common";
import { Footer, Header } from "@/components/layout";
import { EmptyState } from "@/components/ui";

// This server component guides shoppers back to the homepage or clothing catalog cleanly.
export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-muted">
      <Header />
      <main className="mx-auto flex w-full max-w-3xl flex-1 items-center justify-center px-6 py-16">
        <div className="w-full">
          <EmptyState
            icon={<Compass size={22} aria-hidden="true" />}
            title="Page not found"
            description="The page you are looking for may have moved or is no longer available. Explore our clothing collection or return home."
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <PillAction href="/" variant="solid" size="md" showArrow={false}>
                  Back to Home
                </PillAction>
                <PillAction href="/shop" variant="outline" size="md">
                  Shop Clothing
                </PillAction>
              </div>
            }
          />
        </div>
      </main>
      <Footer />
    </div>
  );
}
