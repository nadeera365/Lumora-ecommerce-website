"use client";

// This file renders the responsive Lumora clothing storefront navigation.
import Link from "next/link";
import { Menu, ShoppingBag, UserRound, X } from "lucide-react";
import { useState } from "react";

export interface HeaderProps {
  isAuthenticated?: boolean;
  cartCount?: number;
}

// This constant declares the shared storefront navigation links.
const navigationLinks = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  { href: "/shop?gender=MEN", label: "Men" },
  { href: "/shop?gender=WOMEN", label: "Women" },
  { href: "/tracking", label: "Track Order" },
] as const;

// This component manages the desktop and mobile storefront navigation.
export function Header({ isAuthenticated = false, cartCount = 0 }: HeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // This handler closes the mobile navigation after a destination is selected.
  const closeMenu = () => setIsMenuOpen(false);

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-lg">
      <div className="mx-auto flex h-[72px] max-w-[1240px] items-center gap-4 px-4 sm:px-6">
        <button
          type="button"
          aria-expanded={isMenuOpen}
          aria-controls="mobile-navigation"
          aria-label={isMenuOpen ? "Close menu" : "Open menu"}
          onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
          className="grid size-10 place-items-center rounded-full border border-border bg-surface text-muted md:hidden"
        >
          {isMenuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
        </button>
        <Link href="/" onClick={closeMenu} className="flex items-center gap-2 font-serif text-xl font-semibold text-muted sm:text-2xl" aria-label="Lumora home">
          <span className="grid size-9 place-items-center rounded-full bg-primary text-sm text-primary-foreground">L</span>
          Lumora
        </Link>
        <nav aria-label="Primary navigation" className="hidden flex-1 items-center justify-center gap-6 text-sm font-medium text-muted md:flex">
          {/* This block renders the desktop storefront links. */}
          {navigationLinks.map((link) => (
            <Link key={link.href} href={link.href} className="transition hover:text-accent">{link.label}</Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href={isAuthenticated ? "/account" : "/login"} className="flex h-10 items-center gap-2 rounded-full border border-border bg-surface px-3 text-muted transition hover:border-accent" aria-label={isAuthenticated ? "Account" : "Login"}>
            <UserRound size={18} aria-hidden="true" />
            <span className="hidden text-sm font-medium sm:inline">{isAuthenticated ? "Account" : "Login"}</span>
          </Link>
          <Link href="/cart" className="relative grid size-10 place-items-center rounded-full border border-border bg-surface text-muted transition hover:border-accent" aria-label={`Cart with ${cartCount} items`}>
            <ShoppingBag size={18} aria-hidden="true" />
            {cartCount > 0 ? (
              <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">{cartCount}</span>
            ) : null}
          </Link>
        </div>
      </div>
      {isMenuOpen ? (
        <nav id="mobile-navigation" aria-label="Mobile navigation" className="border-t border-border bg-surface px-4 py-4 md:hidden">
          <div className="grid gap-1">
            {/* This block renders the mobile storefront links. */}
            {navigationLinks.map((link) => (
              <Link key={link.href} href={link.href} onClick={closeMenu} className="rounded-lg px-3 py-3 text-sm font-medium text-muted hover:bg-background">
                {link.label}
              </Link>
            ))}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
