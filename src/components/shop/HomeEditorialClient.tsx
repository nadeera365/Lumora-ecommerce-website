"use client";

// This file renders the compact laptop-friendly editorial homepage reusing shared common components.
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowUpRight, Layers, Shirt, ShoppingBag, Sparkles, Tag } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EditorialPromoTile, PillAction, ProductGrid, SectionHeading } from "@/components/common";
import {
  EditorialMotionConfig,
  MarqueeStrip,
  Reveal,
  ScrollProgressBar,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import type { ShopProduct } from "@/components/shop/ProductCard";
import { SafeImage } from "@/components/shop/SafeImage";
import { Button, EmptyState } from "@/components/ui";
import {
  BENTO_TILES,
  EDITORIAL_SHOWCASE,
  EDITORIAL_STATEMENT,
  HERO_SLIDES,
  ICON_CATEGORY_STRIP,
  SHOWCASE_CARDS,
  STYLE_LINE_CARDS,
  STYLE_LINES_SECTION,
  type CategoryIconKey,
  type HeroSlide,
} from "@/lib/home-content";

// This map binds the 5 compact category icon keys to matching lucide-react icons.
const categoryIconMap: Record<CategoryIconKey, typeof Sparkles> = {
  sparkles: Sparkles,
  shirt: Shirt,
  layers: Layers,
  tag: Tag,
  shoppingBag: ShoppingBag,
};

// This constant sets the slide auto-rotation interval in milliseconds.
const HERO_AUTO_ROTATE_MS = 6500;

// These module-level slices avoid re-filtering static editorial tiles on every hero slide tick.
const TOP_BENTO_TILES = BENTO_TILES.filter((tile) => tile.row === "top");
const BOTTOM_BENTO_TILES = BENTO_TILES.filter((tile) => tile.row === "bottom");
const TOP_STYLE_LINES = STYLE_LINE_CARDS.filter((card) => card.row === "top");
const BOTTOM_STYLE_LINES = STYLE_LINE_CARDS.filter((card) => card.row === "bottom");

// This interface defines optional slide overrides and server-fetched featured clothing.
export interface HomeEditorialClientProps {
  slides?: HeroSlide[];
  featuredProducts?: ShopProduct[];
}

// This component orchestrates the compact homepage with featured products immediately below the hero and icon strip.
export function HomeEditorialClient({ slides = HERO_SLIDES, featuredProducts }: HomeEditorialClientProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const heroRef = useRef<HTMLElement>(null);

  // This scroll binding drives subtle GPU-only vertical drift on the hero background layer.
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const backgroundY = useTransform(scrollYProgress, [0, 1], ["0%", "8%"]);
  const backgroundScale = useTransform(scrollYProgress, [0, 1], [1.01, 1.07]);

  // This effect auto-rotates hero slides when multiple slides exist and motion is not paused.
  useEffect(() => {
    if (slides.length <= 1 || isPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % slides.length);
    }, HERO_AUTO_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [isPaused, prefersReducedMotion, slides.length]);

  const activeSlide = slides[activeIndex] ?? slides[0];
  const hasCutout = Boolean(activeSlide?.cutoutImage);

  return (
    <EditorialMotionConfig>
      <ScrollProgressBar />

      {/* This section renders the compact magazine-cover hero sized so content below peeks above the fold. */}
      <section
        ref={heroRef}
        aria-label="Editorial hero"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocusCapture={() => setIsPaused(true)}
        onBlurCapture={() => setIsPaused(false)}
        className="relative flex h-[340px] max-h-[60vh] w-full flex-col justify-between overflow-hidden bg-primary text-primary-foreground sm:h-[380px] lg:h-[420px]"
      >
        {/* Layer 1: Full-bleed background image with subtle scroll drift. */}
        <motion.div
          style={prefersReducedMotion ? undefined : { y: backgroundY, scale: backgroundScale }}
          className="pointer-events-none absolute inset-0 z-0"
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSlide.id}
              initial={prefersReducedMotion ? false : { opacity: 0.35, scale: 1.03 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0.35 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="relative h-full w-full"
            >
              <SafeImage
                src={activeSlide.backgroundImage}
                alt={activeSlide.backgroundAlt}
                fill
                priority
                sizes="100vw"
                className="object-cover"
              />
            </motion.div>
          </AnimatePresence>

          <div
            aria-hidden="true"
            className={`absolute inset-0 ${
              hasCutout
                ? "bg-gradient-to-b from-primary/35 via-primary/20 to-primary/70"
                : "bg-gradient-to-t from-primary/85 via-primary/45 to-primary/30"
            }`}
          />
        </motion.div>

        {/* Layer 2: Compact condensed display headline and editorial marquee ticker. */}
        <div
          className={`relative mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-4 pt-5 sm:px-6 lg:px-8 ${
            hasCutout ? "z-10" : "z-20"
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-accent">
            {activeSlide.eyebrow}
          </p>
          <h1
            data-testid="hero-headline"
            className="mt-2 max-w-3xl font-display text-4xl font-extrabold uppercase leading-[0.92] tracking-tight text-primary-foreground sm:text-5xl lg:text-6xl"
          >
            {activeSlide.headline}
          </h1>

          <div className="mt-3.5 border-y border-primary-foreground/20 py-1.5">
            <MarqueeStrip
              text={activeSlide.marqueeText}
              className="font-display text-sm font-bold uppercase tracking-[0.2em] text-primary-foreground/85 sm:text-base"
            />
          </div>
        </div>

        {/* Layer 3: Optional transparent PNG foreground cutout overlapping headline and marquee. */}
        {hasCutout && activeSlide.cutoutImage ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 mx-auto flex h-[88%] max-w-xl items-end justify-center">
            <div className="relative h-full w-full">
              <SafeImage
                src={activeSlide.cutoutImage}
                alt={activeSlide.cutoutAlt ?? activeSlide.headline}
                fill
                priority
                sizes="(max-width: 1024px) 80vw, 520px"
                className="object-contain object-bottom"
              />
            </div>
          </div>
        ) : null}

        {/* This bottom bar aligns tagline, PillAction CTA, and slide pagination dots cleanly. */}
        <div className="relative z-30 mx-auto flex w-full max-w-7xl flex-col items-start justify-between gap-3 px-4 pb-5 pt-2 sm:flex-row sm:items-end sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <p className="max-w-md text-xs leading-5 text-primary-foreground/90 sm:text-sm">
              {activeSlide.tagline}
            </p>
            <PillAction href={activeSlide.ctaHref} variant="frosted" size="sm">
              {activeSlide.ctaLabel}
            </PillAction>
          </div>

          <div className="flex items-center gap-3 self-end" aria-label="Hero slide controls">
            <span className="font-display text-xs font-bold tracking-[0.18em] text-primary-foreground/80">
              {String(activeIndex + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
            </span>
            <div className="flex items-center gap-1.5">
              {slides.map((slide, index) => {
                const isActive = index === activeIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    aria-label={`Show slide ${index + 1}: ${slide.headline}`}
                    aria-pressed={isActive}
                    onClick={() => setActiveIndex(index)}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      isActive
                        ? "w-6 bg-primary-foreground"
                        : "w-2 bg-primary-foreground/45 hover:bg-primary-foreground/80"
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* This section renders the 5 compact single-row category pills directly below the hero. */}
      <section aria-label="Browse categories" className="border-b border-border bg-surface py-3">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <nav aria-label="Quick clothing categories" className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
            {ICON_CATEGORY_STRIP.map((category) => {
              const Icon = categoryIconMap[category.icon];
              return (
                <Link
                  key={category.id}
                  href={category.href}
                  className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-background px-3 text-xs font-semibold uppercase tracking-[0.12em] text-primary transition hover:border-accent hover:bg-surface hover:text-accent"
                >
                  <Icon size={15} strokeWidth={1.5} aria-hidden="true" />
                  <span>{category.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </section>

      {/* This section places real live PostgreSQL featured clothing immediately above the fold. */}
      {Array.isArray(featuredProducts) ? (
        <section aria-label="Featured pieces" className="border-b border-border bg-background py-6 md:py-8">
          <div className="mx-auto grid max-w-7xl gap-5 px-4 sm:px-6 lg:px-8">
            <SectionHeading
              eyebrow="Curated for you"
              title="Featured Pieces"
              ctaLabel="View all"
              ctaHref="/shop"
              align="split"
            />
            <ProductGrid
              products={featuredProducts}
              stagger
              emptyFallback={
                <EmptyState
                  title="New pieces are on the way"
                  description="There are no featured products available right now. Browse the full clothing collection."
                  action={
                    <Link href="/shop">
                      <Button variant="outline">Explore clothing</Button>
                    </Link>
                  }
                />
              }
            />
          </div>
        </section>
      ) : null}

      {/* This section renders the compact editorial statement split. */}
      <section aria-label="Editorial statement" className="border-b border-border bg-surface py-6 md:py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              eyebrow={EDITORIAL_STATEMENT.eyebrow}
              title={EDITORIAL_STATEMENT.headline}
              subtitle={EDITORIAL_STATEMENT.copy}
              ctaLabel={EDITORIAL_STATEMENT.ctaLabel}
              ctaHref={EDITORIAL_STATEMENT.ctaHref}
              align="split"
            />
          </Reveal>
        </div>
      </section>

      {/* This section renders the compact asymmetric 2+3 Bento grid via EditorialPromoTile. */}
      <section aria-label="Editorial collections bento" className="border-b border-border bg-background py-6 md:py-8">
        <div className="mx-auto grid max-w-7xl gap-3 px-4 sm:gap-4 sm:px-6 lg:px-8">
          <StaggerGroup className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2">
            {TOP_BENTO_TILES.map((tile) => (
              <StaggerItem key={tile.id}>
                <EditorialPromoTile
                  href={tile.href}
                  image={tile.image}
                  title={tile.title}
                  subtitle={tile.subtitle}
                  sizes="(max-width: 768px) 100vw, 50vw"
                  heightClass="h-[175px] sm:h-[195px] lg:h-[215px]"
                />
              </StaggerItem>
            ))}
          </StaggerGroup>

          <StaggerGroup className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            {BOTTOM_BENTO_TILES.map((tile) => (
              <StaggerItem key={tile.id}>
                <EditorialPromoTile
                  href={tile.href}
                  image={tile.image}
                  title={tile.title}
                  subtitle={tile.subtitle}
                  sizes="(max-width: 640px) 100vw, 33vw"
                  heightClass="h-[155px] sm:h-[175px] lg:h-[190px]"
                />
              </StaggerItem>
            ))}
          </StaggerGroup>
        </div>
      </section>

      {/* This section renders the compact 3+2 typographic Lumora style-lines grid. */}
      <section aria-label="Our style lines" className="border-b border-border bg-surface py-6 md:py-8">
        <div className="mx-auto grid max-w-7xl gap-5 px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              eyebrow={STYLE_LINES_SECTION.eyebrow}
              title={STYLE_LINES_SECTION.headline}
              subtitle={STYLE_LINES_SECTION.subtitle}
              align="center"
            />
          </Reveal>

          <div className="grid gap-3">
            <StaggerGroup className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {TOP_STYLE_LINES.map((line, index) => {
                const isLeadInverse = index === 0;
                return (
                  <StaggerItem key={line.id}>
                    <Link
                      href={line.href}
                      className={`group flex min-h-[76px] flex-col justify-between rounded-2xl border p-4 transition md:min-h-[88px] ${
                        isLeadInverse
                          ? "border-primary bg-primary text-primary-foreground hover:border-accent"
                          : "border-border bg-background text-primary hover:border-accent hover:bg-surface"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-display text-xs font-bold tracking-[0.18em] ${isLeadInverse ? "text-accent" : "text-muted"}`}>
                          LINE {line.code}
                        </span>
                        <ArrowUpRight
                          size={15}
                          aria-hidden="true"
                          className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        />
                      </div>
                      <div className="mt-2">
                        <h3 className="font-display text-xl font-extrabold uppercase tracking-[0.06em]">
                          {line.name}
                        </h3>
                        <p className={`mt-0.5 line-clamp-1 text-xs ${isLeadInverse ? "text-primary-foreground/80" : "text-muted"}`}>
                          {line.tagline}
                        </p>
                      </div>
                    </Link>
                  </StaggerItem>
                );
              })}
            </StaggerGroup>

            <StaggerGroup className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {BOTTOM_STYLE_LINES.map((line) => (
                <StaggerItem key={line.id}>
                  <Link
                    href={line.href}
                    className="group flex min-h-[76px] flex-col justify-between rounded-2xl border border-border bg-background p-4 text-primary transition hover:border-accent hover:bg-surface md:min-h-[88px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold tracking-[0.18em] text-muted">
                        LINE {line.code}
                      </span>
                      <ArrowUpRight
                        size={15}
                        aria-hidden="true"
                        className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      />
                    </div>
                    <div className="mt-2">
                      <h3 className="font-display text-xl font-extrabold uppercase tracking-[0.06em]">
                        {line.name}
                      </h3>
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted">{line.tagline}</p>
                    </div>
                  </Link>
                </StaggerItem>
              ))}
            </StaggerGroup>
          </div>
        </div>
      </section>

      {/* This section renders the compact editorial showcase split and lookbook tiles. */}
      <section aria-label="Editorial showcase" className="border-b border-border bg-background py-6 md:py-8">
        <div className="mx-auto grid max-w-7xl gap-5 px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              eyebrow={EDITORIAL_SHOWCASE.eyebrow}
              title={EDITORIAL_SHOWCASE.headline}
              subtitle={EDITORIAL_SHOWCASE.copy}
              ctaLabel={EDITORIAL_SHOWCASE.ctaLabel}
              ctaHref={EDITORIAL_SHOWCASE.ctaHref}
              align="split"
            />
          </Reveal>

          <StaggerGroup className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[1.25fr_0.75fr]">
            {SHOWCASE_CARDS.map((card, index) => (
              <StaggerItem key={card.id}>
                <EditorialPromoTile
                  href={card.href}
                  image={card.image}
                  label={card.label}
                  title={card.title}
                  subtitle={card.description}
                  sizes={index === 0 ? "(max-width: 1024px) 100vw, 62vw" : "(max-width: 1024px) 100vw, 38vw"}
                  heightClass="h-[175px] sm:h-[200px]"
                />
              </StaggerItem>
            ))}
          </StaggerGroup>
        </div>
      </section>
    </EditorialMotionConfig>
  );
}
