// This file renders compact split or centered editorial section headings with optional CTA.
import { PillAction } from "./PillAction";

// This interface defines the copy, alignment, and optional link CTA for SectionHeading.
export interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaHref?: string;
  align?: "split" | "center";
  titleAs?: "h1" | "h2";
  className?: string;
}

// This component aligns editorial display headings, supporting copy, and optional pill actions.
export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  ctaLabel,
  ctaHref,
  align = "split",
  titleAs = "h2",
  className = "",
}: SectionHeadingProps) {
  const HeadingTag = titleAs;

  if (align === "center") {
    return (
      <div className={`mx-auto max-w-2xl text-center ${className}`}>
        {eyebrow ? (
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-accent">{eyebrow}</p>
        ) : null}
        <HeadingTag className="mt-1.5 font-display text-3xl font-extrabold uppercase leading-[0.95] tracking-tight text-primary sm:text-4xl">
          {title}
        </HeadingTag>
        {subtitle ? <p className="mt-2 text-sm leading-6 text-muted">{subtitle}</p> : null}
        {ctaLabel && ctaHref ? (
          <div className="mt-4 flex justify-center">
            <PillAction href={ctaHref} variant="outline" size="sm">
              {ctaLabel}
            </PillAction>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`grid items-center gap-4 md:grid-cols-[1.1fr_0.9fr] md:gap-8 ${className}`}>
      <div>
        {eyebrow ? (
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-accent">{eyebrow}</p>
        ) : null}
        <HeadingTag className="mt-1 font-display text-3xl font-extrabold uppercase leading-[0.95] tracking-tight text-primary sm:text-4xl">
          {title}
        </HeadingTag>
      </div>

      <div className="flex flex-col items-start gap-3 md:items-end md:text-right">
        {subtitle ? <p className="max-w-lg text-sm leading-6 text-muted">{subtitle}</p> : null}
        {ctaLabel && ctaHref ? (
          <PillAction href={ctaHref} variant="outline" size="sm">
            {ctaLabel}
          </PillAction>
        ) : null}
      </div>
    </div>
  );
}
