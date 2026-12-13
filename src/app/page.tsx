// This file renders the Lumora clothing storefront landing page.
import Image from "next/image";
import Link from "next/link";
import { Header } from "@/components/layout";
import { Footer } from "@/components/layout";
import { Badge, Button, Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui";
import { formatLkr } from "@/lib/currency";

// This constant supplies a featured preview until catalog Module 2 is connected.
const featuredPreview = [
  {
    name: "Cotton Oversized Tee",
    category: "TSHIRTS",
    priceLkr: 4500,
    image: "/images/products/adults-plain-cotton-tshirt-2-pack-teal.jpg",
  },
  {
    name: "Relaxed Lounge Pants",
    category: "PANTS",
    priceLkr: 6900,
    image: "/images/products/women-relaxed-lounge-pants-pink.jpg",
  },
  {
    name: "Striped Beach Dress",
    category: "DRESSES",
    priceLkr: 8900,
    image: "/images/products/women-striped-beach-dress.jpg",
  },
] as const;

// This function composes the Hero, featured preview, Header, and Footer.
export default function HomePage() {
  // This block composes the complete storefront landing page.
  return (
    <div className="min-h-screen bg-background text-muted">
      <Header />
      <main>
        {/* This section presents the editorial clothing Hero. */}
        <section className="mx-auto grid max-w-[1240px] items-center gap-10 px-6 py-16 lg:grid-cols-[1.05fr_.95fr] lg:py-24">
          <div>
            <Badge variant="accent">New season</Badge>
            <h1 className="mt-5 max-w-2xl font-serif text-5xl font-semibold leading-[1.02] tracking-tight text-muted sm:text-6xl lg:text-7xl">
              Clothes for considered everyday living.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-muted">
              Explore a refined clothing-only collection built around effortless silhouettes, dependable fabrics, and complete size options.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/shop"><Button size="lg">Shop collection</Button></Link>
              <Link href="/shop?gender=WOMEN"><Button size="lg" variant="outline">Shop women</Button></Link>
            </div>
          </div>
          <div className="relative h-[460px] overflow-hidden rounded-[2rem] border border-border bg-surface">
            <Image src="/images/banners/banner-mens.jpg" alt="Lumora seasonal clothing collection" fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
          </div>
        </section>

        {/* This section previews the reusable Card and Badge components. */}
        <section className="border-y border-border bg-surface py-16">
          <div className="mx-auto max-w-[1240px] px-6">
            <div className="flex items-end justify-between gap-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">Curated for you</p>
                <h2 className="mt-2 font-serif text-4xl font-semibold">Featured collection</h2>
              </div>
              <Link href="/shop" className="text-sm font-semibold text-muted hover:text-accent">View all</Link>
            </div>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {/* This block renders the featured clothing preview cards. */}
              {featuredPreview.map((product) => (
                <Card key={product.name} className="overflow-hidden">
                  <div className="relative h-72 bg-background">
                    <Image src={product.image} alt={product.name} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover" />
                    <div className="absolute left-4 top-4"><Badge variant="success">In stock</Badge></div>
                  </div>
                  <CardHeader>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted">{product.category}</p>
                    <CardTitle className="mt-2 text-xl">{product.name}</CardTitle>
                  </CardHeader>
                  <CardFooter>
                    <span className="font-semibold text-muted">{formatLkr(product.priceLkr)}</span>
                    <Link href="/shop"><Button size="sm" variant="outline">View</Button></Link>
                  </CardFooter>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* This strip demonstrates Theme 1 semantic success and neutral states. */}
        <section className="mx-auto max-w-[1240px] px-6 py-14">
          <Card>
            <CardContent className="grid gap-6 px-6 py-6 sm:grid-cols-3">
              <div><Badge variant="success">Quality</Badge><p className="mt-3 text-sm text-muted">Clothing selected for comfort and lasting wear.</p></div>
              <div><Badge variant="accent">Sizes</Badge><p className="mt-3 text-sm text-muted">XS through XXL size variant support.</p></div>
              <div><Badge variant="warning">Payments</Badge><p className="mt-3 text-sm text-muted">COD and PayHere checkout options.</p></div>
            </CardContent>
          </Card>
        </section>
      </main>
      <Footer />
    </div>
  );
}
