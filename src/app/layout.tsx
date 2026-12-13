// This file defines the root layout and Theme 1 font families.
import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Playfair_Display } from "next/font/google";
import "./globals.css";

// This constant loads Plus Jakarta Sans for interface text.
const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--lumora-font-sans",
  subsets: ["latin"],
});

// This constant loads Playfair Display for editorial headings.
const playfairDisplay = Playfair_Display({
  variable: "--lumora-font-serif",
  subsets: ["latin"],
});

// This constant defines site metadata for the root document.
export const metadata: Metadata = {
  title: "Lumora",
  description: "Clothing store for men and women",
};

// This function supplies the document shell and global font variables.
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${plusJakartaSans.variable} ${playfairDisplay.variable}`}>
        {children}
      </body>
    </html>
  );
}
