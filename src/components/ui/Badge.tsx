// This file defines semantic status badges for Lumora records.
import type { HTMLAttributes } from "react";

// This type restricts Badge to approved status variants.
export type BadgeVariant = "default" | "success" | "warning" | "danger" | "accent";

// This interface describes a Badge with a variant selector.
export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

// This map assigns each variant to semantic Theme 1 classes.
const badgeClasses: Record<BadgeVariant, string> = {
  default: "bg-background text-muted",
  success: "bg-success-bg text-success",
  warning: "bg-warning-bg text-warning",
  danger: "bg-danger-bg text-danger",
  accent: "bg-accent text-primary-foreground",
};

// This component renders compact status text.
export function Badge({ variant = "default", className = "", ...props }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${badgeClasses[variant]} ${className}`}
      {...props}
    />
  );
}
