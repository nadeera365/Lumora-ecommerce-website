// This file centralizes replaceable editorial storefront copy, links, and validated image paths.

// This union lists the 5 supported lucide-react icon keys for the compact category strip.
export type CategoryIconKey = "sparkles" | "shirt" | "layers" | "tag" | "shoppingBag";

// This interface defines one hero slide with optional transparent cutout foreground layer.
export interface HeroSlide {
  id: string;
  eyebrow: string;
  headline: string;
  tagline: string;
  marqueeText: string;
  ctaLabel: string;
  ctaHref: string;
  backgroundImage: string;
  backgroundAlt: string;
  cutoutImage: string | null;
  cutoutAlt?: string;
}

// This interface defines one icon category item in the horizontal storefront strip.
export interface CategoryStripItem {
  id: string;
  label: string;
  href: string;
  icon: CategoryIconKey;
}

// This interface defines one editorial bento grid tile for collection highlights.
export interface EditorialBentoTile {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  image: string;
  row: "top" | "bottom";
}

// This interface defines one Lumora house style-line card without third-party trademarks.
export interface StyleLineCard {
  id: string;
  code: string;
  name: string;
  tagline: string;
  href: string;
  row: "top" | "bottom";
}

// This interface defines one bottom editorial showcase card.
export interface ShowcaseCard {
  id: string;
  label: string;
  title: string;
  description: string;
  href: string;
  image: string;
}

// This constant defines the rotating layered magazine-cover hero slides.
export const HERO_SLIDES: HeroSlide[] = [
  {
    id: "create-your-style",
    eyebrow: "Editorial Issue 01",
    headline: "CREATE YOUR STYLE",
    tagline: "Sculpted everyday silhouettes tailored in breathable cotton, linen, and midweight fleece.",
    marqueeText: "WEAR LUMORA —",
    ctaLabel: "SHOP NOW",
    ctaHref: "/shop",
    backgroundImage: "/images/banners/banner-mens.jpg",
    backgroundAlt: "Lumora men and unisex tailored seasonal wardrobe",
    cutoutImage: null,
  },
  {
    id: "modern-essentials",
    eyebrow: "Capsule Drop 02",
    headline: "REFINED ESSENTIALS",
    tagline: "Clean lines, tactile neutrals, and complete XS to XXL sizing built for effortless layering.",
    marqueeText: "EVERYDAY FORM —",
    ctaLabel: "EXPLORE EDIT",
    ctaHref: "/shop?sort=newest",
    backgroundImage: "/images/banners/banner-essentials.jpg",
    backgroundAlt: "Lumora monochrome wardrobe essentials",
    cutoutImage: null,
  },
  {
    id: "elevated-layers",
    eyebrow: "Studio Selection 03",
    headline: "ELEVATED LAYERS",
    tagline: "Lightweight overshirts, relaxed trousers, and architectural outerwear designed to last.",
    marqueeText: "LUMORA STUDIO —",
    ctaLabel: "SHOP COLLECTION",
    ctaHref: "/shop?gender=WOMEN",
    backgroundImage: "/images/banners/banner-upgrade.jpg",
    backgroundAlt: "Lumora elevated studio outerwear and layers",
    cutoutImage: null,
  },
];

// This constant defines the editorial statement split displayed directly beneath the hero.
export const EDITORIAL_STATEMENT = {
  eyebrow: "The Lumora Ethos",
  headline: "CONSIDERED CLOTHING FOR MODERN LIVING.",
  copy: "Every Lumora piece begins with drape, fabric weight, and all-day comfort. Explore our clothing-only collection across menswear, womenswear, and unisex staples with transparent whole-LKR pricing and free islandwide shipping.",
  ctaLabel: "SEE MORE",
  ctaHref: "/shop",
} as const;

// This constant defines the 5 compact single-row category pills linking to filtered shop routes.
export const ICON_CATEGORY_STRIP: CategoryStripItem[] = [
  { id: "new-arrivals", label: "New Arrivals", href: "/shop?sort=newest", icon: "sparkles" },
  { id: "tshirts", label: "T-Shirts", href: "/shop?category=TSHIRTS", icon: "shirt" },
  { id: "outerwear", label: "Outerwear", href: "/shop?category=OUTERWEAR", icon: "layers" },
  { id: "dresses", label: "Dresses", href: "/shop?category=DRESSES", icon: "tag" },
  { id: "shop-all", label: "Shop All", href: "/shop", icon: "shoppingBag" },
];

// This constant defines the 2+3 editorial bento tiles reusing validated local clothing assets.
export const BENTO_TILES: EditorialBentoTile[] = [
  {
    id: "mens-tailored",
    title: "MEN'S EDIT",
    subtitle: "Crisp shirts, relaxed chinos & tonal layers",
    href: "/shop?gender=MEN",
    image: "/images/products/men-chino-pants-beige.jpg",
    row: "top",
  },
  {
    id: "womens-fluid",
    title: "WOMEN'S EDIT",
    subtitle: "Fluid dresses, airy knits & sculpted silhouettes",
    href: "/shop?gender=WOMEN",
    image: "/images/products/women-striped-beach-dress.jpg",
    row: "top",
  },
  {
    id: "everyday-tees",
    title: "PURE COTTON TEES",
    subtitle: "Breathable everyday foundations",
    href: "/shop?category=TSHIRTS",
    image: "/images/products/adults-plain-cotton-tshirt-2-pack-teal.jpg",
    row: "bottom",
  },
  {
    id: "cozy-fleece",
    title: "HEAVYWEIGHT FLEECE",
    subtitle: "Relaxed hoodies & studio sweaters",
    href: "/shop?category=HOODIES",
    image: "/images/products/men-cozy-fleece-hoodie-light-teal.jpg",
    row: "bottom",
  },
  {
    id: "studio-outerwear",
    title: "STUDIO LAYERS",
    subtitle: "Transitional knitwear & outerwear",
    href: "/shop?category=OUTERWEAR",
    image: "/images/products/men-stretch-wool-sweater-black.jpg",
    row: "bottom",
  },
];

// This constant defines Lumora's original 3+2 in-house style lines (zero third-party trademarks).
export const STYLE_LINE_CARDS: StyleLineCard[] = [
  {
    id: "noir-line",
    code: "01",
    name: "LUMORA NOIR",
    tagline: "Monochrome evening tailoring & sharp lines",
    href: "/shop?gender=UNISEX",
    row: "top",
  },
  {
    id: "sand-line",
    code: "02",
    name: "SAND & LINEN",
    tagline: "Warm tropical neutrals in breathable weaves",
    href: "/shop?category=SHIRTS",
    row: "top",
  },
  {
    id: "core-line",
    code: "03",
    name: "CORE JERSEY",
    tagline: "Combed cotton essentials for daily rotation",
    href: "/shop?category=TSHIRTS",
    row: "top",
  },
  {
    id: "studio-line",
    code: "04",
    name: "STUDIO LOUNGE",
    tagline: "Relaxed fleece, knits, and travel silhouettes",
    href: "/shop?category=HOODIES",
    row: "bottom",
  },
  {
    id: "atelier-line",
    code: "05",
    name: "ATELIER FORM",
    tagline: "Structured trousers and statement outerwear",
    href: "/shop?category=OUTERWEAR",
    row: "bottom",
  },
];

// This constant defines the 3+2 Style Lines section heading and subtitle.
export const STYLE_LINES_SECTION = {
  eyebrow: "In-House Collections",
  headline: "OUR STYLE LINES",
  subtitle: "Five distinct Lumora design directions tailored for modern silhouettes and effortless daily wear.",
} as const;

// This constant defines the editorial showcase split above the bottom lookbook cards.
export const EDITORIAL_SHOWCASE = {
  eyebrow: "Craft & Proportion",
  headline: "WHERE QUALITY MEETS ELEGANCE",
  copy: "From breathable daytime weaves to structured evening layers, every Lumora garment is cut for clean drape and enduring comfort.",
  ctaLabel: "SEE MORE",
  ctaHref: "/shop",
} as const;

// This constant defines bottom editorial showcase cards for extended lookbook sections.
export const SHOWCASE_CARDS: ShowcaseCard[] = [
  {
    id: "showcase-polos",
    label: "Smart Casual",
    title: "Refined Knit Polos",
    description: "Structured collars paired with breathable knit comfort.",
    href: "/shop?category=SHIRTS",
    image: "/images/products/men-golf-polo-t-shirt-gray.jpg",
  },
  {
    id: "showcase-lounge",
    label: "Relaxed Fit",
    title: "Soft Loungewear",
    description: "Easy movement with tailored proportions from home to city.",
    href: "/shop?category=PANTS",
    image: "/images/products/women-relaxed-lounge-pants-pink.jpg",
  },
];
