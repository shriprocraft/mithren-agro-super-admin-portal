import type { Metadata } from "next";
import { ProductReviewView } from "@/components/products/product-review";

export const metadata: Metadata = { title: "Product review" };

// The product's full review page: every listing detail, images, organic certificates and the decision.
export default async function ProductReviewPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  return <ProductReviewView productId={decodeURIComponent(productId)} />;
}
