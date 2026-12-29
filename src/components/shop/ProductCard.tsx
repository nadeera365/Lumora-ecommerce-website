// This file renders one active clothing product in catalog and featured grids.
import { SafeImage } from "./SafeImage";
import Link from "next/link";
import { Badge, Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui";
import { formatLkr } from "@/lib/currency";

// This type captures the public catalog fields needed to render a product card.
export interface ShopProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  gender: string;
  image: string;
  images?: string[];
  priceLkr: number;
  variants: { id?: string; size: string; stock: number; priceLkr?: number }[];
}

// This component links a product image, details, price, and size availability.
export function ProductCard({ product }: { product: ShopProduct }) {
  // This constant chooses the first usable product image and stable clothing size order.
  const image = product.images?.[0] ?? product.image;
  const sizes = ["XS", "S", "M", "L", "XL", "XXL"].map((size) => product.variants.find((variant) => variant.size === size));

  return (
    <Card className="overflow-hidden">
      <Link href={`/product/${product.slug}`} aria-label={`View ${product.name}`} className="block">
        <div className="relative aspect-[3/4] bg-background">
          <SafeImage src={image} alt={product.name} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" className="object-cover" />
        </div>
      </Link>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap gap-2"><Badge variant="accent">{product.category}</Badge><Badge>{product.gender}</Badge></div>
        <CardTitle className="mt-3 text-xl"><Link href={`/product/${product.slug}`} className="hover:text-accent">{product.name}</Link></CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="font-semibold">{formatLkr(product.priceLkr)}</p>
        <div className="flex flex-wrap gap-2" aria-label="Available sizes">
          {sizes.map((variant, index) => <span key={index} className={`rounded-full border border-border px-2.5 py-1 text-xs ${variant && variant.stock > 0 ? "bg-background text-muted" : "bg-surface text-muted opacity-50"}`} aria-label={`${["XS", "S", "M", "L", "XL", "XXL"][index]}${variant && variant.stock > 0 ? " available" : " out of stock"}`}>{["XS", "S", "M", "L", "XL", "XXL"][index]}</span>)}
        </div>
      </CardContent>
      <CardFooter><Link href={`/product/${product.slug}`} className="text-sm font-semibold text-accent">View details</Link></CardFooter>
    </Card>
  );
}
