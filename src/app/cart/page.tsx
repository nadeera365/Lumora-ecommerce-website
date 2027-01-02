// This file renders the public shopping cart page inside shared storefront chrome.
import type { Metadata } from "next";
import { CartClient } from "@/components/cart/CartClient";
import { Footer, Header } from "@/components/layout";

// This constant defines page metadata for the Lumora shopping cart route.
export const metadata: Metadata = {
  title: "Shopping Cart | Lumora",
  description: "Review your Lumora clothing selections with live whole-LKR pricing and stock checks.",
};

// This server page wraps the interactive CartClient with storefront header and footer.
export default function CartPage() {
  return (
    <div className="min-h-screen bg-background text-muted">
      <Header />
      <main className="mx-auto grid max-w-[1240px] gap-8 px-6 py-12">
        <header>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">Shopping bag</p>
          <h1 className="mt-2 font-serif text-4xl font-semibold">Your cart</h1>
          <p className="mt-3 max-w-2xl text-muted">
            Prices and stock availability are verified directly with Lumora inventory. Shipping is always free.
          </p>
        </header>
        <CartClient />
      </main>
      <Footer />
    </div>
  );
}
