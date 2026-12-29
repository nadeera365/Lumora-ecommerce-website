// This file loads featured clothing from PostgreSQL and composes the compact editorial homepage.
import { Footer, Header } from "@/components/layout";
import { HomeEditorialClient } from "@/components/shop/HomeEditorialClient";
import { Badge, Card, CardContent } from "@/components/ui";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// This server component queries featured active clothing and renders the editorial landing page.
export default async function HomePage() {
  // This query selects only storefront-safe fields for up to 4 active featured items (1 balanced desktop row).
  const featured = await prisma.product.findMany({
    where: { isActive: true, isFeatured: true },
    orderBy: { createdAt: "desc" },
    take: 4,
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      category: true,
      gender: true,
      image: true,
      images: true,
      priceLkr: true,
      isFeatured: true,
      variants: {
        where: { isActive: true },
        orderBy: { size: "asc" },
        select: { id: true, size: true, stock: true, priceLkr: true },
      },
    },
  });

  return (
    <div className="min-h-screen bg-background text-muted">
      <Header />
      <main>
        {/* This client island renders the compact hero, icon strip, featured grid, bento, style lines, and showcase. */}
        <HomeEditorialClient featuredProducts={featured} />

        {/* This compact strip highlights core Lumora sizing, quality, and payment commitments. */}
        <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-8 lg:px-8">
          <Card>
            <CardContent className="grid gap-4 px-5 py-5 sm:grid-cols-3">
              <div>
                <Badge variant="success">Quality</Badge>
                <p className="mt-2 text-xs leading-5 sm:text-sm">Clothing selected for comfort and lasting wear.</p>
              </div>
              <div>
                <Badge variant="accent">Sizes</Badge>
                <p className="mt-2 text-xs leading-5 sm:text-sm">XS through XXL size variant support.</p>
              </div>
              <div>
                <Badge variant="warning">Payments</Badge>
                <p className="mt-2 text-xs leading-5 sm:text-sm">COD and PayHere checkout options.</p>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>
      <Footer />
    </div>
  );
}
