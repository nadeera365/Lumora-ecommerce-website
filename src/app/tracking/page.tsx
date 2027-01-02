// This file renders the public order tracking page inside shared storefront chrome.
import type { Metadata } from "next";
import { SectionHeading } from "@/components/common";
import { Footer, Header } from "@/components/layout";
import { OrderTrackingClient } from "@/components/orders/OrderTrackingClient";
import { parsePayHereNoticeParam } from "@/lib/order-ui";

// This constant defines page metadata for the Lumora public tracking route.
export const metadata: Metadata = {
  title: "Track Order | Lumora",
  description: "Check live fulfillment and payment status for your Lumora clothing order.",
};

// This type defines asynchronous searchParams accepted by Next.js App Router pages.
type TrackingPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// This server page forwards optional ?orderNo= and ?payment= query params safely to OrderTrackingClient.
export default async function TrackingPage({ searchParams }: TrackingPageProps) {
  const params = await searchParams;
  const rawOrderNo = typeof params.orderNo === "string" ? params.orderNo : "";
  const paymentNotice = parsePayHereNoticeParam(
    typeof params.payment === "string"
      ? params.payment
      : typeof params.status === "string"
        ? params.status
        : undefined,
  );

  return (
    <div className="min-h-screen bg-background text-muted">
      <Header />
      <main className="mx-auto grid max-w-4xl gap-6 px-4 py-8 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Order tracking"
          title="Track your order"
          subtitle="Follow your Lumora parcel from order confirmation to islandwide delivery."
          titleAs="h1"
          align="split"
        />
        <OrderTrackingClient initialOrderNo={rawOrderNo} paymentNotice={paymentNotice} />
      </main>
      <Footer />
    </div>
  );
}
