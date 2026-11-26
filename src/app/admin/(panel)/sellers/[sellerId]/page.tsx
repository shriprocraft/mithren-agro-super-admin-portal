import type { Metadata } from "next";
import { SellerReviewView } from "@/components/sellers/seller-review";

export const metadata: Metadata = { title: "Seller review" };

// The seller's full review page: every submitted detail, unmasked, and the approval decision.
export default async function SellerReviewPage({ params }: { params: Promise<{ sellerId: string }> }) {
  const { sellerId } = await params;
  return <SellerReviewView sellerId={decodeURIComponent(sellerId)} />;
}
