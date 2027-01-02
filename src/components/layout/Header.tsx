"use client";

// This file renders a compact 3-zone editorial header with a wide search bar, live cart badge, and mobile drawer.
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Menu, Search, ShoppingBag, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useOptionalCustomerAuthModal } from "@/components/auth/CustomerAuthModalContext";
import { useOptionalCart } from "@/components/cart/CartProvider";
import { Button } from "@/components/ui";

// This interface defines optional auth and cart count overrides for the header.
export interface HeaderProps {
  isAuthenticated?: boolean;
  cartCount?: number;
}

// This constant declares the primary left-zone editorial navigation links.
const desktopNavLinks = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  { href: "/shop?sort=newest", label: "Collections" },
  { href: "/tracking", label: "Track" },
] as const;

// This constant declares the full set of mobile drawer navigation links.
const mobileNavLinks = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop All" },
  { href: "/shop?sort=newest", label: "Collections" },
  { href: "/shop?gender=MEN", label: "Men" },
  { href: "/shop?gender=WOMEN", label: "Women" },
  { href: "/tracking", label: "Track Order" },
] as const;

// This component renders a compact sticky header with a dead-center wordmark and wide pill search bar.
export function Header({ isAuthenticated = false, cartCount }: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const cartContext = useOptionalCart();
  const authModal = useOptionalCustomerAuthModal();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // This boolean combines explicit server auth props with the quiet client session check.
  const effectiveAuthenticated = Boolean(isAuthenticated || authModal?.isAuthenticated);

  // This value resolves the hydration-safe badge count from live cart state or an explicit prop.
  const displayCartCount = typeof cartCount === "number"
    ? cartCount
    : cartContext?.hydrated
      ? cartContext.itemCount
      : 0;

  // This effect listens to page scroll to apply a subtle frosted border and shadow.
  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 12);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // This handler closes the mobile drawer after navigation or search submission.
  const closeMenu = () => setIsMenuOpen(false);

  // This handler safely navigates to /shop with the trimmed search term encoded in the URL.
  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    closeMenu();
    if (!trimmed) {
      router.push("/shop");
      return;
    }
    router.push(`/shop?search=${encodeURIComponent(trimmed)}`);
  };

  return (
    <MotionConfig reducedMotion="user">
      <header
        className={`sticky top-0 z-50 border-b transition-all duration-300 ${
          isScrolled
            ? "border-border bg-background/90 shadow-sm backdrop-blur-md"
            : "border-border/75 bg-background/95 backdrop-blur-sm"
        }`}
      >
        <div className="mx-auto grid h-14 max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 sm:px-6 md:h-16 lg:px-8">
          {/* This left zone renders the mobile drawer toggle and compact uppercase navigation links. */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-expanded={isMenuOpen}
              aria-controls="mobile-navigation"
              aria-label={isMenuOpen ? "Close menu" : "Open menu"}
              onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
              className="grid size-9 place-items-center rounded-full border border-border bg-surface text-primary transition hover:border-accent lg:hidden"
            >
              {isMenuOpen ? <X size={17} aria-hidden="true" /> : <Menu size={17} aria-hidden="true" />}
            </button>

            <nav aria-label="Primary navigation" className="hidden items-center gap-5 lg:flex">
              {desktopNavLinks.map((link) => {
                const isActive = link.href === "/"
                  ? pathname === "/"
                  : pathname === link.href.split("?")[0] && !link.href.includes("?");
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`group relative whitespace-nowrap py-1 text-xs font-semibold uppercase tracking-[0.14em] transition ${
                      isActive ? "text-primary" : "text-muted hover:text-primary"
                    }`}
                  >
                    {link.label}
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 -bottom-0.5 h-[1.5px] origin-left bg-primary transition-transform duration-300 ${
                        isActive ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
                      }`}
                    />
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* This center zone anchors the bold condensed LUMORA. brand wordmark dead-center. */}
          <Link
            href="/"
            onClick={closeMenu}
            aria-label="Lumora home"
            className="justify-self-center font-display text-2xl font-extrabold uppercase tracking-[0.12em] text-primary transition hover:text-accent sm:text-[26px]"
          >
            LUMORA<span className="text-accent">.</span>
          </Link>

          {/* This right zone provides a wider comfortable search pill, account link, and live cart badge. */}
          <div className="flex min-w-0 items-center justify-end gap-2">
            <form
              role="search"
              aria-label="Search clothing"
              onSubmit={handleSearchSubmit}
              className="hidden h-9 w-52 items-center rounded-full border border-border bg-surface px-3.5 transition focus-within:border-accent md:flex md:h-10 lg:w-64 xl:w-80"
            >
              <Search size={16} aria-hidden="true" className="shrink-0 text-muted" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search shirts, hoodies, dresses..."
                aria-label="Search clothing"
                className="min-w-0 flex-1 bg-transparent px-2.5 text-sm text-primary placeholder:text-muted focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="grid size-5 shrink-0 place-items-center rounded-full text-muted transition hover:bg-background hover:text-primary"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              ) : null}
            </form>

            {effectiveAuthenticated ? (
              <Link
                href="/account"
                aria-label="Account"
                className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-primary transition hover:border-accent md:h-10"
              >
                <UserRound size={16} aria-hidden="true" />
                <span className="hidden text-xs font-semibold uppercase tracking-[0.12em] xl:inline">
                  Account
                </span>
              </Link>
            ) : authModal ? (
              <button
                type="button"
                aria-label="Login"
                onClick={() => authModal.openAuthModal("login")}
                className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-primary transition hover:border-accent md:h-10"
              >
                <UserRound size={16} aria-hidden="true" />
                <span className="hidden text-xs font-semibold uppercase tracking-[0.12em] xl:inline">
                  Login
                </span>
              </button>
            ) : (
              <Link
                href="/login"
                aria-label="Login"
                className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-primary transition hover:border-accent md:h-10"
              >
                <UserRound size={16} aria-hidden="true" />
                <span className="hidden text-xs font-semibold uppercase tracking-[0.12em] xl:inline">
                  Login
                </span>
              </Link>
            )}

            <Link
              href="/cart"
              aria-label={`Cart with ${displayCartCount} items`}
              className="relative grid size-9 shrink-0 place-items-center rounded-full border border-border bg-surface text-primary transition hover:border-accent md:size-10"
            >
              <ShoppingBag size={16} aria-hidden="true" />
              {displayCartCount > 0 ? (
                <motion.span
                  key={displayCartCount}
                  initial={{ scale: 0.7 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 20 }}
                  data-testid="header-cart-badge"
                  className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground"
                >
                  {displayCartCount}
                </motion.span>
              ) : null}
            </Link>
          </div>
        </div>

        {/* This animated drawer exposes full-width mobile search, storefront links, and cart badge. */}
        <AnimatePresence>
          {isMenuOpen ? (
            <motion.nav
              id="mobile-navigation"
              aria-label="Mobile navigation"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-border bg-surface lg:hidden"
            >
              <div className="grid gap-3 px-4 py-3.5">
                <form
                  role="search"
                  aria-label="Mobile search clothing"
                  onSubmit={handleSearchSubmit}
                  className="flex h-10 w-full items-center rounded-full border border-border bg-background px-3.5 focus-within:border-accent"
                >
                  <Search size={16} aria-hidden="true" className="shrink-0 text-muted" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search shirts, hoodies, dresses..."
                    aria-label="Mobile search clothing"
                    className="min-w-0 flex-1 bg-transparent px-2.5 text-sm text-primary placeholder:text-muted focus:outline-none"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      aria-label="Clear mobile search"
                      onClick={() => setSearchQuery("")}
                      className="mr-1 grid size-5 shrink-0 place-items-center rounded-full text-muted hover:text-primary"
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  ) : null}
                  <Button type="submit" size="sm" variant="primary" className="h-7 px-3 text-[11px] uppercase">
                    Go
                  </Button>
                </form>

                <div className="grid gap-1">
                  {mobileNavLinks.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={closeMenu}
                      className="rounded-xl px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary transition hover:bg-background"
                    >
                      {link.label}
                    </Link>
                  ))}

                  {/* This control mirrors account or modal sign-in inside the mobile menu drawer. */}
                  {effectiveAuthenticated ? (
                    <Link
                      href="/account"
                      onClick={closeMenu}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary transition hover:bg-background"
                    >
                      <UserRound size={15} aria-hidden="true" />
                      Account
                    </Link>
                  ) : authModal ? (
                    <button
                      type="button"
                      onClick={() => {
                        closeMenu();
                        authModal.openAuthModal("login");
                      }}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold uppercase tracking-[0.14em] text-primary transition hover:bg-background"
                    >
                      <UserRound size={15} aria-hidden="true" />
                      Sign In
                    </button>
                  ) : (
                    <Link
                      href="/login"
                      onClick={closeMenu}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary transition hover:bg-background"
                    >
                      <UserRound size={15} aria-hidden="true" />
                      Login
                    </Link>
                  )}

                  {/* This link mirrors the live cart badge inside the mobile menu drawer. */}
                  <Link
                    href="/cart"
                    onClick={closeMenu}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary transition hover:bg-background"
                  >
                    <span className="flex items-center gap-2">
                      <ShoppingBag size={15} aria-hidden="true" />
                      Cart
                    </span>
                    {displayCartCount > 0 ? (
                      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                        {displayCartCount}
                      </span>
                    ) : null}
                  </Link>
                </div>
              </div>
            </motion.nav>
          ) : null}
        </AnimatePresence>
      </header>
    </MotionConfig>
  );
}
