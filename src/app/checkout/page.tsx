// This file renders the authenticated storefront checkout page inside shared Lumora header and footer chrome.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import { SectionHeading } from "@/components/common";
import { Footer, Header } from "@/components/layout";
import { normalizeSafeOrderNo, parsePayHereNoticeParam } from "@/lib/order-ui";
import { isPayHereConfigured } from "@/lib/payhere";
import { getCurrentUser } from "@/server/guards";

// This constant defines page metadata for the Lumora checkout route.
export const metadata: Metadata = {
  title: "Checkout | Lumora",
  description: "Complete your Lumora clothing order with whole-LKR pricing and free islandwide shipping.",
};

// This type defines asynchronous searchParams accepted by the Next.js App Router checkout page.
type CheckoutPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

// This server page enforces an active database-backed session and checks PayHere config strictly on the server.
export default async function CheckoutPage({ searchParams }: CheckoutPageProps) {
  // This defense-in-depth server check redirects unauthenticated or deactivated visitors back to login.
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/checkout");
  }

  // This boolean flag exposes only PayHere availability to the client without ever leaking secrets.
  const payhereEnabled = isPayHereConfigured();
  const params = searchParams ? await searchParams : {};
  const paymentNotice = parsePayHereNoticeParam(
    typeof params.payment === "string"
      ? params.payment
      : typeof params.status === "string"
        ? params.status
        : undefined,
  );
  const paymentOrderNo = normalizeSafeOrderNo(typeof params.orderNo === "string" ? params.orderNo : undefined);

  return (
    <div className="min-h-screen bg-background text-muted">
      <Header />
      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Secure checkout"
          title="Checkout"
          subtitle="Confirm your delivery details and complete your order with free islandwide shipping."
          titleAs="h1"
          align="split"
        />
        <CheckoutClient
          payhereEnabled={payhereEnabled}
          paymentNotice={paymentNotice}
          paymentOrderNo={paymentOrderNo}
        />
      </main>
      <Footer />
    </div>
  );
}
