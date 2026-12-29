"use client";

// This file renders a compact product quick-view modal composing the shared Modal, QuantityStepper, and SizeSelector.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useOptionalCart } from "@/components/cart/CartProvider";
import { QuantityStepper } from "@/components/common";
import { Badge, Button, Modal } from "@/components/ui";
import { formatLkr } from "@/lib/currency";
import type { ShopProduct } from "./ProductCard";
import { SafeImage } from "./SafeImage";
import { SizeSelector, type SizeVariant } from "./SizeSelector";

// This interface defines visibility and product props for QuickViewModal.
export interface QuickViewModalProps {
  product: ShopProduct;
  open: boolean;
  onClose: () => void;
}

// This component previews product details, sizes, stock-capped quantity, and optional cart actions inside UI Modal.
export function QuickViewModal({ product, open, onClose }: QuickViewModalProps) {
  const cartContext = useOptionalCart();
  const images = product.images?.length ? product.images : [product.image];
  const [activeImage, setActiveImage] = useState(images[0]);
  const [selectedSize, setSelectedSize] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // This array normalizes product variants into SizeVariant records for SizeSelector.
  const normalizedVariants: SizeVariant[] = product.variants.map((variant) => ({
    id: variant.id ?? `${product.id}-${variant.size}`,
    size: variant.size,
    stock: variant.stock,
    priceLkr: variant.priceLkr ?? product.priceLkr,
  }));

  const selectedRawVariant = product.variants.find((variant) => variant.size === selectedSize);
  const selectedVariant = normalizedVariants.find((variant) => variant.size === selectedSize);
  const inStock = normalizedVariants.some((variant) => variant.stock > 0);
  const canAddToCart = Boolean(cartContext && selectedRawVariant?.id);

  // This calculation resolves remaining available stock after accounting for units already in cart.
  const inCartQuantity = selectedRawVariant?.id && cartContext
    ? (cartContext.cart.items.find((item) => item.variantId === selectedRawVariant.id)?.quantity
      ?? cartContext.storedItems.find((item) => item.variantId === selectedRawVariant.id)?.quantity
      ?? 0)
    : 0;
  const remainingStock = selectedVariant ? Math.max(0, selectedVariant.stock - inCartQuantity) : 0;
  const isStockExhausted = Boolean(selectedVariant && (selectedVariant.stock === 0 || inCartQuantity >= selectedVariant.stock));

  // This effect resets local modal state when opened for a product.
  useEffect(() => {
    if (!open) return;
    setActiveImage(images[0]);
    setSelectedSize("");
    setQuantity(1);
    setSuccessMessage("");
    setErrorMessage("");
  }, [open, product.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // This handler adds the selected variant and quantity through CartProvider when mounted.
  const handleQuickAdd = async () => {
    if (!cartContext || !selectedRawVariant?.id || !selectedVariant) return;
    setSuccessMessage("");
    setErrorMessage("");

    if (selectedVariant.stock === 0 || inCartQuantity + quantity > selectedVariant.stock) {
      setErrorMessage(`Only ${selectedVariant.stock} available in size ${selectedVariant.size}.`);
      return;
    }

    setIsAdding(true);
    try {
      const resolved = await cartContext.addItem(selectedRawVariant.id, quantity, selectedVariant.stock);
      if (!resolved) {
        setErrorMessage("Unable to add item to cart. Please try again.");
        return;
      }
      const line = resolved.items.find((entry) => entry.variantId === selectedRawVariant.id);
      if (line && !line.isValid) {
        setErrorMessage(line.issue ?? "This size could not be added due to stock availability.");
        return;
      }
      setQuantity(1);
      setSuccessMessage(`Added ${quantity} × ${product.name} (${selectedVariant.size}) to your cart.`);
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product.name}
      description={formatLkr(selectedVariant?.priceLkr ?? product.priceLkr)}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          <Link
            href={`/product/${product.slug}`}
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center rounded-full border border-border bg-primary px-4 text-xs font-semibold text-primary-foreground transition hover:bg-accent"
          >
            View full details
          </Link>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[175px_1fr]">
        {/* This column renders the compact image preview and optional thumbnail switcher. */}
        <div className="grid content-start gap-2">
          <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl border border-border bg-background">
            <SafeImage
              src={activeImage}
              alt={product.name}
              fill
              sizes="175px"
              className="object-cover object-top"
            />
          </div>
          {images.length > 1 ? (
            <div className="flex gap-1.5" aria-label="Quick view thumbnails">
              {images.slice(0, 4).map((image, index) => (
                <button
                  key={`${image}-${index}`}
                  type="button"
                  aria-label={`Preview image ${index + 1}`}
                  aria-pressed={image === activeImage}
                  onClick={() => setActiveImage(image)}
                  className={`relative aspect-[4/5] w-10 overflow-hidden rounded-lg border ${
                    image === activeImage ? "border-accent" : "border-border"
                  }`}
                >
                  <SafeImage src={image} alt="" fill sizes="40px" className="object-cover object-top" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* This column renders badges, description, SizeSelector, QuantityStepper, and cart add. */}
        <div className="grid content-start gap-3">
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="accent">{product.category}</Badge>
            <Badge>{product.gender}</Badge>
            <Badge variant={inStock ? "success" : "danger"}>{inStock ? "In stock" : "Out of stock"}</Badge>
          </div>

          <p className="line-clamp-3 text-xs leading-5 text-muted">{product.description}</p>

          <SizeSelector
            variants={normalizedVariants}
            selectedSize={selectedSize}
            onSelect={(size) => {
              setSelectedSize(size);
              setQuantity(1);
              setSuccessMessage("");
              setErrorMessage("");
            }}
          />

          {selectedVariant ? (
            <p className="text-xs text-muted">
              {selectedVariant.stock} available in size {selectedVariant.size}
              {inCartQuantity > 0 ? ` (${inCartQuantity} in cart)` : ""}
            </p>
          ) : null}

          {cartContext ? (
            <div className="grid gap-2.5 pt-1">
              <QuantityStepper
                value={quantity}
                maxStock={remainingStock}
                disabled={!selectedVariant || isStockExhausted}
                itemLabel={product.name}
                onChange={setQuantity}
              />
              <Button
                size="sm"
                fullWidth
                isLoading={isAdding}
                disabled={!canAddToCart || isStockExhausted}
                onClick={() => void handleQuickAdd()}
              >
                {isStockExhausted && selectedVariant && selectedVariant.stock > 0
                  ? "Max Stock in Cart"
                  : "Add to Cart"}
              </Button>
            </div>
          ) : null}

          {successMessage ? (
            <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-success-bg px-3 py-2 text-xs text-success">
              <span>{successMessage}</span>
              <Link href="/cart" onClick={onClose} className="font-semibold underline">
                View cart
              </Link>
            </div>
          ) : null}

          {errorMessage ? (
            <p role="alert" className="rounded-xl border border-border bg-danger-bg px-3 py-2 text-xs text-danger">
              {errorMessage}
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
