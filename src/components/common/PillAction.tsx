// This file renders a unified pill CTA link or button with subtle arrow-glide interaction.
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui";

// This union restricts PillAction to approved Theme 1 pill appearances.
export type PillActionVariant = "outline" | "solid" | "frosted";

// This interface defines navigation or action props for PillAction.
export interface PillActionProps {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  variant?: PillActionVariant;
  size?: "sm" | "md";
  showArrow?: boolean;
  className?: string;
}

// This map binds PillAction variants to semantic Theme 1 classes.
const linkVariantClasses: Record<PillActionVariant, string> = {
  outline: "border-primary bg-transparent text-primary hover:bg-primary hover:text-primary-foreground",
  solid: "border-primary bg-primary text-primary-foreground hover:border-accent hover:bg-accent",
  frosted: "border-primary-foreground/75 bg-primary/40 text-primary-foreground backdrop-blur-md hover:bg-primary-foreground hover:text-primary",
};

// This map provides compact pill sizing aligned with laptop-friendly typography.
const sizeClasses: Record<"sm" | "md", string> = {
  sm: "h-8 px-4 text-[11px] tracking-[0.16em]",
  md: "h-9 px-5 text-xs tracking-[0.18em]",
};

// This component renders a consistent pill CTA using Next Link or the shared Button primitive.
export function PillAction({
  children,
  href,
  onClick,
  variant = "outline",
  size = "md",
  showArrow = true,
  className = "",
}: PillActionProps) {
  const iconSize = size === "sm" ? 12 : 14;
  const content = (
    <>
      <span>{children}</span>
      {showArrow ? (
        <ArrowRight
          size={iconSize}
          aria-hidden="true"
          className="transition-transform duration-300 group-hover:translate-x-1"
        />
      ) : null}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={`group inline-flex items-center justify-center gap-2 rounded-full border font-bold uppercase transition ${sizeClasses[size]} ${linkVariantClasses[variant]} ${className}`}
      >
        {content}
      </Link>
    );
  }

  const buttonVariant = variant === "solid" ? "primary" : "outline";
  return (
    <Button
      size={size === "sm" ? "sm" : "md"}
      variant={buttonVariant}
      onClick={onClick}
      className={`group uppercase tracking-[0.16em] ${className}`}
    >
      {content}
    </Button>
  );
}
