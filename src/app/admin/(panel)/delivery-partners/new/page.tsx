import type { Metadata } from "next";
import { PartnerCreateView } from "@/components/delivery-partners/partner-create";

export const metadata: Metadata = { title: "Add delivery partner" };

export default function NewDeliveryPartnerPage() {
  return <PartnerCreateView />;
}
