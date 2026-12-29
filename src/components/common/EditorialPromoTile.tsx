// This file renders a reusable overlay promotional photo tile for Bento and Showcase grids.
import Link from "next/link";
import { SafeImage } from "@/components/shop/SafeImage";
import { ArrowRight } from "lucide-react";

// This interface defines the image, text overlay, link target, and height classes for a promo tile.
export interface EditorialPromoTileProps {
  href: string;
  image: string;
  title: string;
  subtitle?: string;
  label?: string;
  ctaLabel?: string;
  sizes: string;
  heightClass: string;
}

// This component pairs SafeImage hover zoom, a gradient scrim, and a frosted pill CTA inside one link.
export function EditorialPromoTile({
  href,
  image,
  title,
  subtitle,
  label,
  ctaLabel = "SHOP NOW",
  sizes,
  heightClass,
}: EditorialPromoTileProps) {
  return (
    <Link
      href={href}
      className={`group relative block w-full overflow-hidden rounded-2xl border border-border bg-primary ${heightClass}`}
    >
      <SafeImage
        src={image}
        alt={title}
        fill
        sizes={sizes}
        className="object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-primary/85 via-primary/30 to-transparent"
      />
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-1 p-4 text-primary-foreground sm:p-5">
        {label ? (
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-accent">
            {label}
          </span>
        ) : null}
        <h3 className="font-display text-2xl font-extrabold uppercase leading-none tracking-tight sm:text-3xl">
          {title}
        </h3>
        {subtitle ? (
          <p className="line-clamp-1 text-xs text-primary-foreground/85">{subtitle}</p>
        ) : null}
        <span className="mt-1.5 inline-flex h-8 items-center gap-1.5 rounded-full border border-primary-foreground/75 bg-primary/40 px-4 text-[10px] font-bold uppercase tracking-[0.16em] text-primary-foreground backdrop-blur-md transition group-hover:bg-primary-foreground group-hover:text-primary">
          <span>{ctaLabel}</span>
          <ArrowRight
            size={12}
            aria-hidden="true"
            className="transition-transform duration-300 group-hover:translate-x-1"
          />
        </span>
      </div>
    </Link>
  );
}
