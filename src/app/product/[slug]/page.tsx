// This file loads one active product and its active size variants from PostgreSQL.
import { notFound } from "next/navigation";
import { Header, Footer } from "@/components/layout";
import { ProductDetailClient } from "@/components/shop/ProductDetailClient";
import { prisma } from "@/lib/prisma";

// This type describes the asynchronous product route segment.
type ProductPageProps = { params: Promise<{ slug: string }> };

// This server page renders only active products visible through the public API.
export default async function ProductPage({ params }: ProductPageProps) {
  // This query loads an active product and only active variant fields used by shoppers.
  const { slug } = await params;
  const product = await prisma.product.findFirst({ where: { slug, isActive: true }, select: { id: true, slug: true, name: true, description: true, category: true, gender: true, image: true, images: true, priceLkr: true, isFeatured: true, variants: { where: { isActive: true }, orderBy: { size: "asc" }, select: { id: true, size: true, stock: true, priceLkr: true } } } });
  if (!product) notFound();
  return <div className="min-h-screen bg-background text-muted"><Header /><main className="mx-auto max-w-[1240px] px-6 py-12"><ProductDetailClient product={product} /></main><Footer /></div>;
}
