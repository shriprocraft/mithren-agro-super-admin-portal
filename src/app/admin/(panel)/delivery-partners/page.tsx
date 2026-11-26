import type { Metadata } from "next";
import { PartnersView } from "@/components/delivery-partners/partners-view";

export const metadata: Metadata = { title: "Delivery partners" };

export default function DeliveryPartnersPage() {
  return <PartnersView />;
}
