// This file loads featured clothing from PostgreSQL for the storefront landing page.
import Image from "next/image";
import Link from "next/link";
import { Header, Footer } from "@/components/layout";
import { Badge, Button, Card, CardContent, EmptyState } from "@/components/ui";
import { ProductCard } from "@/components/shop/ProductCard";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// This server component queries featured active clothing and composes the landing page.
export default async function HomePage() {
  // This query selects active featured products with public active variant availability.
  const featured = await prisma.product.findMany({ where: { isActive: true, isFeatured: true }, orderBy: { createdAt: "desc" }, take: 3, select: { id: true, slug: true, name: true, description: true, category: true, gender: true, image: true, images: true, priceLkr: true, isFeatured: true, variants: { where: { isActive: true }, orderBy: { size: "asc" }, select: { id: true, size: true, stock: true, priceLkr: true } } } });
  return <div className="min-h-screen bg-background text-muted"><Header /><main>
    <section className="mx-auto grid max-w-[1240px] items-center gap-10 px-6 py-16 lg:grid-cols-[1.05fr_.95fr] lg:py-24"><div><Badge variant="accent">New season</Badge><h1 className="mt-5 max-w-2xl font-serif text-5xl font-semibold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">Clothes for considered everyday living.</h1><p className="mt-6 max-w-xl text-base leading-7">Explore a refined clothing-only collection built around effortless silhouettes, dependable fabrics, and complete size options.</p><div className="mt-8 flex flex-wrap gap-3"><Link href="/shop"><Button size="lg">Shop collection</Button></Link><Link href="/shop?gender=WOMEN"><Button size="lg" variant="outline">Shop women</Button></Link></div></div><div className="relative h-[460px] overflow-hidden rounded-[2rem] border border-border bg-surface"><Image src="/images/banners/banner-mens.jpg" alt="Lumora seasonal clothing collection" fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" /></div></section>
    <section className="border-y border-border bg-surface py-16"><div className="mx-auto max-w-[1240px] px-6"><div className="flex items-end justify-between gap-6"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">Curated for you</p><h2 className="mt-2 font-serif text-4xl font-semibold">Featured collection</h2></div><Link href="/shop" className="text-sm font-semibold hover:text-accent">View all</Link></div><div className="mt-8">{featured.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{featured.map((product) => <ProductCard key={product.id} product={product} />)}</div> : <EmptyState title="New pieces are on the way" description="There are no featured products available right now. Browse the full clothing collection." action={<Link href="/shop"><Button variant="outline">Explore clothing</Button></Link>} />}</div></div></section>
    <section className="mx-auto max-w-[1240px] px-6 py-14"><Card><CardContent className="grid gap-6 px-6 py-6 sm:grid-cols-3"><div><Badge variant="success">Quality</Badge><p className="mt-3 text-sm">Clothing selected for comfort and lasting wear.</p></div><div><Badge variant="accent">Sizes</Badge><p className="mt-3 text-sm">XS through XXL size variant support.</p></div><div><Badge variant="warning">Payments</Badge><p className="mt-3 text-sm">COD and PayHere checkout options.</p></div></CardContent></Card></section>
  </main><Footer /></div>;
}
