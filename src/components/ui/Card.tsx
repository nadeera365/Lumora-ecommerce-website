// This file defines composable card primitives using Theme 1 surfaces.
import type { HTMLAttributes } from "react";

// This component renders the outer card container.
export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-2xl border border-border bg-surface ${className}`} {...props} />;
}

// This component renders a card header region.
export function CardHeader({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`p-6 ${className}`} {...props} />;
}

// This component renders a card title with editorial typography.
export function CardTitle({ className = "", ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={`font-serif text-2xl font-semibold text-muted ${className}`} {...props} />;
}

// This component renders supporting card description text.
export function CardDescription({ className = "", ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={`mt-2 text-sm leading-6 text-muted ${className}`} {...props} />;
}

// This component renders card body content.
export function CardContent({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`px-6 pb-6 ${className}`} {...props} />;
}

// This component renders card actions or footer content.
export function CardFooter({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`flex items-center justify-between gap-3 border-t border-border px-6 py-4 ${className}`} {...props} />;
}
