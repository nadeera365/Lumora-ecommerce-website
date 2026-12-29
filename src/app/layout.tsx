// This file defines the root layout, Theme 1 font families, and server-seeded auth/cart providers.
import type { Metadata } from "next";
import { Barlow_Condensed, Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import { CustomerAuthModalProvider, type CustomerSessionUser } from "@/components/auth/CustomerAuthModalContext";
import { CartProvider } from "@/components/cart/CartProvider";
import { getCurrentUser } from "@/server/guards";
import "./globals.css";

// This constant loads Plus Jakarta Sans for clean interface text.
const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--lumora-font-sans",
  subsets: ["latin"],
});

// This constant loads Playfair Display for classic editorial headings.
const playfairDisplay = Playfair_Display({
  variable: "--lumora-font-serif",
  subsets: ["latin"],
});

// This constant loads Barlow Condensed for bold high-fashion display headlines.
const barlowCondensed = Barlow_Condensed({
  variable: "--lumora-font-display",
  weight: ["600", "700", "800"],
  subsets: ["latin"],
});

// This constant defines site metadata for the root document.
export const metadata: Metadata = {
  title: "Lumora",
  description: "Clothing store for men and women",
};

// This helper safely reads the optional authenticated user without redirecting or exposing secrets.
async function readOptionalInitialUser(): Promise<CustomerSessionUser | null> {
  try {
    const current = await getCurrentUser();
    if (!current) return null;
    return {
      id: current.id,
      name: current.name,
      email: current.email,
      role: current.role,
    };
  } catch {
    // This branch safely falls back to guest state during static prerendering or cookie absence.
    return null;
  }
}

// This function supplies the document shell, global font variables, and hydration-safe providers.
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const initialUser = await readOptionalInitialUser();

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${plusJakartaSans.variable} ${playfairDisplay.variable} ${barlowCondensed.variable} font-sans antialiased`}>
        {/* These providers supply server-seeded customer auth modal and cart state across pages. */}
        <CustomerAuthModalProvider initialUser={initialUser}>
          <CartProvider>{children}</CartProvider>
        </CustomerAuthModalProvider>
      </body>
    </html>
  );
}
