"use client";

import * as React from "react";
import Link from "next/link";
import { CircleCheck, CircleX, EyeOff, RotateCcw } from "lucide-react";
import { ApiImage } from "@/components/admin/api-image";
import type { ConfirmOptions } from "@/components/admin/confirm-dialog";
import { DetailList, InlineAlert, LoadingState, SectionTitle, StatusBadge } from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, SheetContent } from "@/components/ui/dialog";
import { productsApi } from "@/lib/api/admin";
import { useApi, type attempt as attemptFn } from "@/lib/api/hooks";
import type { ProductDetail as ProductDetailData } from "@/lib/api/types";
import { formatDate, formatINR } from "@/lib/format";

interface Props {
  productId: string | null;
  onClose: () => void;
  onChanged: () => void;
  attempt: typeof attemptFn;
  confirm: (options: ConfirmOptions) => void;
}

export function ProductDetailDrawer({ productId, onClose, onChanged, attempt, confirm }: Props) {
  const detail = useApi(() => (productId ? productsApi.get(productId) : Promise.resolve(null)), [productId]);
  const product = detail.data && detail.data.id === productId ? detail.data : null;
  const changed = () => {
    detail.reload();
    onChanged();
  };
  return (
    <Dialog open={Boolean(productId)} onOpenChange={(o) => !o && onClose()}>
      {productId && (
        <SheetContent title={product?.title ?? "Product"} description={product ? `${product.id} · ${product.seller.shop_name ?? "Unknown seller"}` : productId}>
          {product ? (
            <ProductDetail product={product} attempt={attempt} confirm={confirm} onChanged={changed} />
          ) : detail.error ? (
            <InlineAlert tone="danger" title="Couldn't load this product">{detail.error}</InlineAlert>
          ) : (
            <LoadingState />
          )}
        </SheetContent>
      )}
    </Dialog>
  );
}

function ProductDetail({ product, attempt, confirm, onChanged }: { product: ProductDetailData } & Pick<Props, "attempt" | "confirm" | "onChanged">) {
  const approve = () =>
    confirm({
      title: `Approve “${product.title}”?`,
      description: "The product becomes Approved and Listed. It shows on the storefront while the seller also lists it.",
      confirmLabel: "Approve and list",
      onConfirm: () => attempt(() => productsApi.approve(product.id), `“${product.title}” is approved and listed.`, onChanged),
    });
  const reject = () =>
    confirm({
      title: `Reject “${product.title}”?`,
      description: "The listing is marked Rejected and stays off the storefront. The seller is not notified by email.",
      confirmLabel: "Reject product",
      tone: "danger",
      reason: { label: "Rejection reason", placeholder: "e.g. Images do not match the listing title" },
      onConfirm: (reason) => attempt(() => productsApi.reject(product.id, reason), `“${product.title}” is rejected.`, onChanged),
    });
  const unlist = () =>
    confirm({
      title: `Unlist “${product.title}”?`,
      description: "Listing moderation: the product stays approved but is removed from the storefront.",
      confirmLabel: "Unlist product",
      tone: "danger",
      reason: { label: "Moderation reason", placeholder: "e.g. Weight complaint under investigation" },
      onConfirm: (reason) => attempt(() => productsApi.unlist(product.id, reason), `“${product.title}” is unlisted.`, onChanged),
    });
  const relist = () =>
    confirm({
      title: `Relist “${product.title}”?`,
      description:
        product.seller.status === "suspended"
          ? "This seller is suspended, so the product stays off the storefront until the seller is reinstated."
          : "The product is listed again and shows on the storefront while the seller also lists it.",
      confirmLabel: "Relist product",
      onConfirm: () => attempt(() => productsApi.relist(product.id), `“${product.title}” is listed again.`, onChanged),
    });

  const images = product.images.length ? product.images : product.image ? [product.image] : [];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge domain="approval" value={product.approval_status} />
        {product.approval_status === "approved" && <StatusBadge domain="listing" value={product.listing_status} />}
        {!product.seller_listed && <StatusBadge domain="listing" value="unlisted" />}
      </div>
      <div className="flex flex-wrap gap-2">
        {product.approval_status === "pending" && (
          <>
            <Button onClick={approve}>
              <CircleCheck aria-hidden="true" />
              Approve
            </Button>
            <Button variant="destructive" onClick={reject}>
              <CircleX aria-hidden="true" />
              Reject
            </Button>
          </>
        )}
        {product.approval_status === "approved" && product.listing_status === "listed" && (
          <Button variant="destructive" onClick={unlist}>
            <EyeOff aria-hidden="true" />
            Unlist
          </Button>
        )}
        {product.approval_status === "approved" && product.listing_status === "unlisted" && (
          <Button variant="outline" onClick={relist}>
            <RotateCcw aria-hidden="true" />
            Relist
          </Button>
        )}
      </div>
      {!product.seller_listed && (
        <InlineAlert tone="info" title="Hidden by the seller">
          The seller&apos;s own settings in the Seller Portal keep this product off the storefront, whatever is decided here.
        </InlineAlert>
      )}
      {product.rejection_reason && product.approval_status === "rejected" && <InlineAlert tone="danger" title="Rejection reason">{product.rejection_reason}</InlineAlert>}
      {product.moderation_note && product.listing_status === "unlisted" && <InlineAlert tone="warning" title="Moderation note">{product.moderation_note}</InlineAlert>}

      <section>
        <SectionTitle>Images</SectionTitle>
        {images.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {images.map((src) => (
              <li key={src} className="overflow-hidden rounded-xl border border-border">
                <ApiImage src={src} alt={product.title} className="aspect-square w-full" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">The seller hasn&apos;t added images.</p>
        )}
      </section>

      <DetailList
        items={[
          { label: "Category", value: product.catalog_category ? `${product.catalog_category.name} (seller: ${product.category})` : product.category },
          { label: "Seller", value: <Link href={`/admin/sellers?seller=${product.seller.id}`} className="text-primary hover:underline">{product.seller.shop_name ?? product.seller.id}</Link> },
          { label: "Seller status", value: <StatusBadge domain="apiSeller" value={product.seller.status} /> },
          { label: "Submitted", value: formatDate(product.submitted_at) },
          { label: "Reviewed", value: product.reviewed_at ? `${formatDate(product.reviewed_at)}${product.reviewed_by ? ` by ${product.reviewed_by}` : ""}` : "Not yet" },
          { label: "Description", value: product.description ?? "—" },
        ]}
      />

      <section>
        <SectionTitle>Options and stock</SectionTitle>
        {product.variants.length ? (
          <div className="relative overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[420px] text-sm">
              <caption className="sr-only">Options</caption>
              <thead className="bg-secondary/70 text-left text-[13px] font-semibold text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2">Option</th>
                  <th scope="col" className="px-3 py-2">SKU</th>
                  <th scope="col" className="px-3 py-2 text-right">Price</th>
                  <th scope="col" className="px-3 py-2 text-right">MRP</th>
                  <th scope="col" className="px-3 py-2 text-right">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {product.variants.map((v) => (
                  <tr key={v.id}>
                    <td className="px-3 py-2">{v.label}</td>
                    <td className="px-3 py-2 font-mono text-xs">{v.sku}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatINR(v.price_paise)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{v.mrp_paise === null ? "—" : formatINR(v.mrp_paise)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{v.stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Sold as one item: {formatINR(product.price_paise)}, {product.stock} in stock.
          </p>
        )}
      </section>
    </div>
  );
}
