"use client";

// This file renders product imagery with smooth crossfade, sticky details, and stock-capped cart integration.
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { QuantityStepper } from "@/components/common";
import { Badge, Button } from "@/components/ui";
import { formatLkr } from "@/lib/currency";
import type { ShopProduct } from "./ProductCard";
import { SafeImage } from "./SafeImage";
import { SizeSelector, type SizeVariant } from "./SizeSelector";

// This interface describes the active product detail payload from the public endpoint.
export interface ProductDetail extends ShopProduct {
  variants: SizeVariant[];
}

// This component provides an accessible gallery, hover zoom, sticky info column, and stock-aware cart controls.
export function ProductDetailClient({ product }: { product: ProductDetail }) {
  const images = product.images?.length ? product.images : [product.image];
  const { cart, storedItems, addItem } = useCart();
  const [activeImage, setActiveImage] = useState(images[0]);
  const [selectedSize, setSelectedSize] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // This lookup resolves the selected size variant and how many units are already in the cart.
  const variant = product.variants.find((item) => item.size === selectedSize);
  const validatedEntry = variant ? cart.items.find((entry) => entry.variantId === variant.id) : undefined;
  const storedEntry = variant ? storedItems.find((entry) => entry.variantId === variant.id) : undefined;
  const inCartQuantity = validatedEntry ? validatedEntry.quantity : (storedEntry?.quantity ?? 0);
  const remainingStock = variant ? Math.max(0, variant.stock - inCartQuantity) : 0;
  const isStockExhausted = Boolean(variant && (variant.stock === 0 || inCartQuantity >= variant.stock));
  const maxStepperQuantity = Math.max(1, remainingStock);

  // This handler keeps quantity within the remaining stock available to add.
  const changeQuantity = (next: number) => {
    setErrorMessage("");
    setQuantity(Math.min(maxStepperQuantity, Math.max(1, next)));
  };

  // This handler resets stepper quantity and feedback notices when switching sizes.
  const handleSizeSelect = (size: string) => {
    setSelectedSize(size);
    setQuantity(1);
    setSuccessMessage("");
    setErrorMessage("");
  };

  // This handler validates stock limits and adds the selected variant via CartProvider.
  const handleAddToCart = async () => {
    if (!variant) return;
    setSuccessMessage("");
    setErrorMessage("");

    if (variant.stock === 0) {
      setErrorMessage("This size is currently out of stock.");
      return;
    }

    if (inCartQuantity + quantity > variant.stock) {
      setErrorMessage(`Only ${variant.stock} available in size ${variant.size}.`);
      return;
    }

    setIsAdding(true);
    try {
      const resolved = await addItem(variant.id, quantity, variant.stock);
      if (!resolved) {
        setErrorMessage("Unable to add item to cart. Please check available stock and try again.");
        return;
      }

      const updatedItem = resolved.items.find((entry) => entry.variantId === variant.id);
      if (updatedItem && !updatedItem.isValid) {
        setErrorMessage(updatedItem.issue ?? "This item could not be added due to stock availability.");
        return;
      }

      const nextRemaining = Math.max(0, variant.stock - (updatedItem?.quantity ?? inCartQuantity + quantity));
      setQuantity(Math.max(1, Math.min(quantity, nextRemaining || 1)));
      setSuccessMessage(`Added ${quantity} × ${product.name} (${variant.size}) to your cart.`);
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
        {/* This section renders the primary product image with smooth crossfade and desktop hover zoom. */}
        <section aria-label="Product images" className="grid gap-4">
          <div className="group relative aspect-[3/4] overflow-hidden rounded-2xl border border-border bg-surface">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeImage}
                initial={{ opacity: 0.25 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0.25 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="relative h-full w-full"
              >
                <SafeImage
                  src={activeImage}
                  alt={product.name}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover transition-transform duration-700 ease-out lg:group-hover:scale-105"
                />
              </motion.div>
            </AnimatePresence>
          </div>
          {images.length > 1 ? (
            <div className="flex gap-3" aria-label="Image thumbnails">
              {images.map((image, index) => (
                <button
                  type="button"
                  key={`${image}-${index}`}
                  aria-label={`Show image ${index + 1}`}
                  aria-pressed={image === activeImage}
                  onClick={() => setActiveImage(image)}
                  className={`relative aspect-[3/4] w-20 overflow-hidden rounded-xl border transition ${
                    image === activeImage ? "border-accent ring-2 ring-accent/40" : "border-border hover:border-accent"
                  }`}
                >
                  <SafeImage src={image} alt="" fill sizes="80px" className="object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </section>

        {/* This sticky column renders product metadata, size selection, quantity stepper, and Add to Cart feedback. */}
        <section className="grid content-start gap-6 lg:sticky lg:top-28 lg:self-start">
          <div className="flex flex-wrap gap-2">
            <Badge variant="accent">{product.category}</Badge>
            <Badge>{product.gender}</Badge>
            <Badge variant={product.variants.some((item) => item.stock > 0) ? "success" : "danger"}>
              {product.variants.some((item) => item.stock > 0) ? "In stock" : "Out of stock"}
            </Badge>
          </div>

          <div>
            <h1 className="font-serif text-4xl font-semibold text-primary">{product.name}</h1>
            <p className="mt-3 text-xl font-semibold text-primary">{formatLkr(variant?.priceLkr ?? product.priceLkr)}</p>
          </div>

          <p className="leading-7 text-muted">{product.description}</p>

          <SizeSelector variants={product.variants} selectedSize={selectedSize} onSelect={handleSizeSelect} />

          {variant ? (
            <p className="text-sm text-muted">
              {variant.stock} available in size {variant.size}
              {inCartQuantity > 0 ? ` (${inCartQuantity} already in your cart)` : ""}
            </p>
          ) : null}

          <div className="grid max-w-xs gap-2">
            <label htmlFor="product-quantity" className="text-sm font-semibold text-primary">Quantity</label>
            <QuantityStepper
              outputId="product-quantity"
              value={quantity}
              maxStock={remainingStock}
              disabled={!variant || isStockExhausted}
              onChange={changeQuantity}
            />
          </div>

          <motion.div whileTap={!variant || isStockExhausted ? undefined : { scale: 0.985 }}>
            <Button
              size="lg"
              fullWidth
              isLoading={isAdding}
              disabled={!variant || isStockExhausted}
              onClick={handleAddToCart}
            >
              {isStockExhausted && variant && variant.stock > 0 ? "Max Stock in Cart" : "Add to Cart"}
            </Button>
          </motion.div>

          {isStockExhausted && variant && variant.stock > 0 && !errorMessage ? (
            <p role="status" className="rounded-xl border border-border bg-warning-bg px-4 py-3 text-sm text-warning">
              All {variant.stock} available units of size {variant.size} are already in your cart.{" "}
              <Link href="/cart" className="font-semibold underline">
                View cart
              </Link>
            </p>
          ) : null}

          {successMessage ? (
            <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-success-bg px-4 py-3 text-sm text-success">
              <span>{successMessage}</span>
              <Link href="/cart" className="font-semibold underline">
                View cart
              </Link>
            </div>
          ) : null}

          {errorMessage ? (
            <p role="alert" className="rounded-xl border border-border bg-danger-bg px-4 py-3 text-sm text-danger">
              {errorMessage}
            </p>
          ) : null}
        </section>
      </div>
    </MotionConfig>
  );
}
