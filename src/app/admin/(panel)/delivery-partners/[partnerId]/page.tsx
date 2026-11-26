import type { Metadata } from "next";
import { PartnerDetailView } from "@/components/delivery-partners/partner-detail";

export const metadata: Metadata = { title: "Delivery partner" };

// A delivery partner's full page: access, login details, pincodes, vehicle and ID, and deliveries.
export default async function DeliveryPartnerPage({ params }: { params: Promise<{ partnerId: string }> }) {
  const { partnerId } = await params;
  return <PartnerDetailView partnerId={decodeURIComponent(partnerId)} />;
}
