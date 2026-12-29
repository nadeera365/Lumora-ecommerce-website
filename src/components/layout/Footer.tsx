// This file renders the Lumora clothing storefront footer.
import Link from "next/link";
import { Button, Input } from "@/components/ui";

// This component provides brand, shop, customer care, and newsletter sections.
export function Footer() {
  return (
    <footer className="border-t border-border bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-6 py-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.5fr]">
        <div>
          <div className="flex items-center gap-2 font-serif text-2xl font-semibold">
            <span className="grid size-9 place-items-center rounded-full bg-surface text-sm text-muted">L</span>
            Lumora
          </div>
          <p className="mt-4 max-w-xs text-sm leading-6 text-primary-foreground/75">Thoughtful clothing essentials for everyday living.</p>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.16em]">Shop</h2>
          <nav className="mt-4 grid gap-3 text-sm text-primary-foreground/75" aria-label="Footer shop links">
            <Link href="/shop" className="hover:text-primary-foreground">All Clothing</Link>
            <Link href="/shop?gender=WOMEN" className="hover:text-primary-foreground">Women</Link>
            <Link href="/shop?gender=MEN" className="hover:text-primary-foreground">Men</Link>
            <Link href="/shop?gender=UNISEX" className="hover:text-primary-foreground">Unisex</Link>
          </nav>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.16em]">Customer Care</h2>
          <nav className="mt-4 grid gap-3 text-sm text-primary-foreground/75" aria-label="Footer customer care links">
            <Link href="/tracking" className="hover:text-primary-foreground">Track Order</Link>
            <Link href="/account" className="hover:text-primary-foreground">My Account</Link>
            <Link href="/shipping" className="hover:text-primary-foreground">Shipping</Link>
            <Link href="/returns" className="hover:text-primary-foreground">Returns</Link>
            <Link href="/contact" className="hover:text-primary-foreground">Contact</Link>
          </nav>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.16em]">Stay in the loop</h2>
          <p className="mt-4 text-sm leading-6 text-primary-foreground/75">New drops and Lumora journal updates.</p>
          <form className="mt-4 flex gap-2">
            <Input type="email" required aria-label="Email address" placeholder="Your email" className="min-w-0 flex-1" />
            <Button type="submit" size="md" variant="secondary">Join</Button>
          </form>
        </div>
      </div>
      <div className="mx-auto max-w-[1240px] px-6 pb-6">
        <p className="border-t border-primary-foreground/20 pt-5 text-xs text-primary-foreground/60">© 2026 Lumora. All rights reserved.</p>
      </div>
    </footer>
  );
}
