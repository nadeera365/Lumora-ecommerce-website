"use client";

// This file renders product imagery, size availability, quantity, and cart placeholder.
import { SafeImage } from "./SafeImage";
import { useState } from "react";
import { Badge, Button } from "@/components/ui";
import { formatLkr } from "@/lib/currency";
import { SizeSelector, type SizeVariant } from "./SizeSelector";
import type { ShopProduct } from "./ProductCard";

// This interface describes the active product detail payload from the public endpoint.
export interface ProductDetail extends ShopProduct { variants: SizeVariant[] }

// This component provides an accessible gallery and stock-aware purchase controls.
export function ProductDetailClient({ product }: { product: ProductDetail }) {
  const images = product.images?.length ? product.images : [product.image];
  const [activeImage, setActiveImage] = useState(images[0]);
  const [selectedSize, setSelectedSize] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState("");
  const variant = product.variants.find((item) => item.size === selectedSize);
  // This handler keeps quantity within the selected variant's current stock.
  const changeQuantity = (next: number) => setQuantity(Math.min(variant?.stock ?? 1, Math.max(1, next)));
  // This handler presents an explicit integration point until Module 3 cart endpoints exist.
  const addToCart = () => setNotice("Cart integration will be available soon.");
  return <div className="grid gap-10 lg:grid-cols-2">
    <section aria-label="Product images" className="grid gap-4">
      <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-border bg-surface"><SafeImage src={activeImage} alt={product.name} fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" /></div>
      {images.length > 1 ? <div className="flex gap-3" aria-label="Image thumbnails">{images.map((image, index) => <button type="button" key={`${image}-${index}`} aria-label={`Show image ${index + 1}`} aria-pressed={image === activeImage} onClick={() => setActiveImage(image)} className={`relative aspect-[3/4] w-20 overflow-hidden rounded-xl border ${image === activeImage ? "border-accent" : "border-border"}`}><SafeImage src={image} alt="" fill sizes="80px" className="object-cover" /></button>)}</div> : null}
    </section>
    <section className="grid content-start gap-6">
      <div className="flex flex-wrap gap-2"><Badge variant="accent">{product.category}</Badge><Badge>{product.gender}</Badge><Badge variant={product.variants.some((item) => item.stock > 0) ? "success" : "danger"}>{product.variants.some((item) => item.stock > 0) ? "In stock" : "Out of stock"}</Badge></div>
      <div><h1 className="font-serif text-4xl font-semibold">{product.name}</h1><p className="mt-3 text-xl font-semibold">{formatLkr(variant?.priceLkr ?? product.priceLkr)}</p></div>
      <p className="leading-7 text-muted">{product.description}</p>
      <SizeSelector variants={product.variants} selectedSize={selectedSize} onSelect={(size) => { setSelectedSize(size); setQuantity(1); setNotice(""); }} />
      {variant ? <p className="text-sm text-muted">{variant.stock} available in size {variant.size}</p> : null}
      <div className="grid max-w-xs gap-2"><label htmlFor="product-quantity" className="text-sm font-semibold">Quantity</label><div className="flex items-center gap-3"><Button variant="outline" aria-label="Decrease quantity" disabled={!variant || quantity <= 1} onClick={() => changeQuantity(quantity - 1)}>−</Button><output id="product-quantity" aria-live="polite" className="min-w-8 text-center">{quantity}</output><Button variant="outline" aria-label="Increase quantity" disabled={!variant || quantity >= variant.stock} onClick={() => changeQuantity(quantity + 1)}>+</Button></div></div>
      <Button size="lg" disabled={!variant} onClick={addToCart}>Add to Cart</Button>
      {notice ? <p role="status" className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">{notice}</p> : null}
    </section>
  </div>;
}
