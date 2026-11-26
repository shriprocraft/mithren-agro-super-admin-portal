"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CircleCheck, CircleX, ExternalLink, EyeOff, RotateCcw } from "lucide-react";
import { ApiImage } from "@/components/admin/api-image";
import { ApiView } from "@/components/admin/api-state";
import { InlineAlert, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { BackLink, DocumentsGrid, Fields, NotProvided, OtherAnswers, ReviewSection, SectionNav, code, show } from "@/components/review/review-parts";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/api/client";
import { productsApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { ProductDetail, ProductVariant } from "@/lib/api/types";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";

// Listing details each section below shows; any other one appears under "Other listing details".
const SHOWN_DETAILS = new Set([
  "origin", "seasonality", "season_months", "harvest_date", "packed_date", "storage", "custom_category", "emoji", "details",
  "organic_claim", "certificate_id",
  "status", "available", "archived", "min_qty", "max_qty", "low_stock_threshold",
]);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "pricing", label: "Pricing & tax" },
  { id: "inventory", label: "Inventory & packs" },
  { id: "seller", label: "Seller" },
  { id: "images", label: "Images" },
  { id: "organic", label: "Organic & certificates" },
  { id: "other", label: "Other details" },
  { id: "decision", label: "Decision" },
];

export function ProductReviewView({ productId }: { productId: string }) {
  const params = useSearchParams();
  const fromApprovals = params.get("from") === "approvals";
  const detail = useApi(() => productsApi.get(productId), [productId]);
  const back = fromApprovals ? { href: "/admin/products/approvals", label: "Back to product approvals" } : { href: "/admin/products", label: "Back to products" };
  return (
    <>
      <BackLink href={back.href}>{back.label}</BackLink>
      <ApiView state={detail} label="Loading the product…">
        {(product) => <ProductReview product={product} onChanged={detail.reload} />}
      </ApiView>
    </>
  );
}

const discount = (v: { price_paise: number; mrp_paise: number | null }) =>
  v.mrp_paise && v.mrp_paise > v.price_paise ? `${Math.round(((v.mrp_paise - v.price_paise) / v.mrp_paise) * 100)}% below MRP` : null;

const packOf = (v: ProductVariant) => (v.size ? `Size ${v.size}` : v.pack_size && v.unit ? `${v.pack_size} ${v.unit}` : null);

function ProductReview({ product, onChanged }: { product: ProductDetail; onChanged: () => void }) {
  const { attempt, confirm, confirmDialog } = useAdmin();
  const meta = product.listing_details ?? {};
  const details = (meta.details && typeof meta.details === "object" ? meta.details : {}) as Record<string, unknown>;
  const seller = product.seller_detail;
  const claim = product.organic_claim;
  const claimsOrganic = claim === "certified" || claim === "in_conversion";

  const approve = () =>
    confirm({
      title: `Approve “${product.title}”?`,
      description: claimsOrganic
        ? "The product becomes Approved and Listed, and its organic claim is shown to customers. Check the certificate on this page first."
        : "The product becomes Approved and Listed. It shows on the storefront while the seller also lists it.",
      confirmLabel: "Approve and list",
      onConfirm: () => attempt(() => productsApi.approve(product.id), `“${product.title}” is approved and listed.`, onChanged),
    });
  const reject = () =>
    confirm({
      title: `Reject “${product.title}”?`,
      description: "The listing is marked Rejected and stays off the storefront. The seller sees your reason in the Seller App.",
      confirmLabel: "Reject product",
      tone: "danger",
      reason: { label: "Rejection reason", placeholder: "e.g. Organic certificate has expired", hint: "Recorded on the product and in the audit log." },
      onConfirm: (reason) => attempt(() => productsApi.reject(product.id, reason), `“${product.title}” is rejected.`, onChanged),
    });
  const unlist = () =>
    confirm({
      title: `Unlist “${product.title}”?`,
      description: "The product stays approved but is removed from the storefront.",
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

  const actions = (
    <>
      {product.approval_status === "pending" && (
        <>
          <Button variant="destructive" onClick={reject}>
            <CircleX aria-hidden="true" />
            Reject
          </Button>
          <Button onClick={approve}>
            <CircleCheck aria-hidden="true" />
            Approve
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
    </>
  );

  const images = product.images.length ? product.images : product.image ? [product.image] : [];
  const prices = product.variants.length ? product.variants : [{ id: "single", label: "Single item", sku: "", price_paise: product.price_paise, mrp_paise: null, stock: product.stock, size: null, pack_size: null, unit: null }];
  const months = Array.isArray(meta.season_months) ? (meta.season_months as number[]).map((m) => MONTHS[m - 1] ?? String(m)) : null;

  return (
    <>
      <PageHeader
        title={product.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="approval" value={product.approval_status} />
            {product.approval_status === "approved" && <StatusBadge domain="listing" value={product.listing_status} />}
            {!product.seller_listed && <StatusBadge domain="listing" value="unlisted" />}
            <StatusBadge domain="organicClaim" value={claim ?? "none"} />
            <span>Submitted {formatDate(product.submitted_at)}</span>
            <span className="font-mono text-xs">{product.id}</span>
          </span>
        }
        actions={actions}
      />
      {!product.seller_listed && (
        <InlineAlert tone="info" title="Hidden by the seller" className="mb-5">
          The seller&apos;s own settings in the Seller App keep this product off the storefront, whatever is decided here.
        </InlineAlert>
      )}
      {product.rejection_reason && product.approval_status === "rejected" && <InlineAlert tone="danger" title="Rejection reason" className="mb-5">{product.rejection_reason}</InlineAlert>}
      {product.moderation_note && product.listing_status === "unlisted" && <InlineAlert tone="warning" title="Moderation note" className="mb-5">{product.moderation_note}</InlineAlert>}
      <SectionNav items={SECTIONS} />

      <div className="grid gap-5">
        <ReviewSection id="overview" title="Product overview & descriptions">
          <Fields
            items={[
              { label: "Title", value: show(product.title) },
              { label: "Seller's category", value: show(product.category) },
              { label: "Storefront category", value: product.catalog_category ? product.catalog_category.name : <NotProvided /> },
              { label: "Seller's own category name", value: show(meta.custom_category) },
              { label: "Description", value: show(product.description) },
              { label: "Origin", value: show(meta.origin) },
              { label: "Seasonality", value: show(meta.seasonality === "year_round" ? "Year-round" : meta.seasonality === "seasonal" ? "Seasonal" : meta.seasonality) },
              { label: "Season months", value: show(months) },
              { label: "Harvest date", value: show(meta.harvest_date) },
              { label: "Packed date", value: show(meta.packed_date) },
              { label: "Storage instructions", value: show(meta.storage) },
              { label: "Icon", value: show(meta.emoji) },
            ]}
          />
          <div>
            <h3 className="mb-3 text-sm font-semibold text-foreground">Category details (expiry, ingredients, fabric, manufacturer…)</h3>
            {Object.keys(details).length ? <OtherAnswers answers={details} shown={new Set()} /> : <p className="text-sm text-muted-foreground">Not provided: the seller entered no category details.</p>}
          </div>
        </ReviewSection>

        <ReviewSection id="pricing" title="Pricing, margins, tax & HSN">
          <Fields
            items={[
              { label: "Price shown (lowest option)", value: formatINR(product.price_paise) },
              { label: "HSN code", value: show(details.hsn ?? details.hsn_code ?? null) },
              { label: "GST rate", value: show(details.gst_rate ?? details.tax_rate ?? null) },
              { label: "Platform commission", value: <Link href="/admin/commissions" className="text-primary hover:underline">Set per category on the Commissions page</Link> },
            ]}
          />
          <p className="text-xs text-muted-foreground">The Seller App doesn&apos;t ask for HSN or GST rate yet, so they show as Not provided unless the seller entered them as category details.</p>
          <div className="relative overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[520px] text-sm">
              <caption className="sr-only">Prices by option</caption>
              <thead className="bg-secondary/70 text-left text-[13px] font-semibold text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2">Option</th>
                  <th scope="col" className="px-3 py-2 text-right">Price</th>
                  <th scope="col" className="px-3 py-2 text-right">MRP</th>
                  <th scope="col" className="px-3 py-2">Discount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {prices.map((v) => (
                  <tr key={v.id}>
                    <td className="px-3 py-2">{v.label}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatINR(v.price_paise)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{v.mrp_paise === null ? <NotProvided /> : formatINR(v.mrp_paise)}</td>
                    <td className="px-3 py-2">{discount(v) ?? <span className="text-muted-foreground">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ReviewSection>

        <ReviewSection id="inventory" title="Inventory & pack specs">
          <Fields
            items={[
              { label: "Total stock", value: product.stock },
              { label: "Options", value: product.variants.length || "Sold as one item" },
              { label: "Minimum order quantity", value: show(meta.min_qty) },
              { label: "Maximum order quantity", value: show(meta.max_qty) },
              { label: "Low-stock alert at", value: show(meta.low_stock_threshold) },
              { label: "Available to order (seller)", value: show(meta.available) },
              { label: "Seller App status", value: show(meta.status) },
              { label: "Archived by the seller", value: show(meta.archived) },
              { label: "Active", value: product.is_active ? "Yes" : "No" },
              { label: "Last updated", value: product.updated_at ? formatDateTime(product.updated_at) : <NotProvided /> },
            ]}
          />
          {product.variants.length > 0 && (
            <div className="relative overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[560px] text-sm">
                <caption className="sr-only">Options and stock</caption>
                <thead className="bg-secondary/70 text-left text-[13px] font-semibold text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2">Option</th>
                    <th scope="col" className="px-3 py-2">Size / pack</th>
                    <th scope="col" className="px-3 py-2">SKU</th>
                    <th scope="col" className="px-3 py-2 text-right">Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {product.variants.map((v) => (
                    <tr key={v.id}>
                      <td className="px-3 py-2">{v.label}</td>
                      <td className="px-3 py-2">{packOf(v) ?? <NotProvided />}</td>
                      <td className="px-3 py-2 font-mono text-xs">{v.sku}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{v.stock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ReviewSection>

        <ReviewSection
          id="seller"
          title="Seller"
          actions={
            <Link href={`/admin/sellers/${product.seller.id}`} className="text-sm font-medium text-primary hover:underline">
              Open the seller&apos;s full review
            </Link>
          }
        >
          <Fields
            items={[
              { label: "Shop", value: show(seller?.shop_name ?? product.seller.shop_name) },
              { label: "Seller status", value: <StatusBadge domain="apiSeller" value={product.seller.status} /> },
              { label: "Owner", value: show(seller?.owner_name) },
              { label: "Business email", value: show(seller?.email) },
              { label: "Phone", value: show(seller?.phone) },
              { label: "Location", value: show([seller?.city, seller?.state].filter(Boolean).join(", ")) },
              { label: "Business registration number", value: code(seller?.registration_number) },
            ]}
          />
        </ReviewSection>

        <ReviewSection id="images" title={`All product images (${images.length})`}>
          {images.length ? (
            <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {images.map((src, i) => (
                <li key={src} className="overflow-hidden rounded-xl border border-border">
                  <ApiImage src={src} alt={`${product.title}, image ${i + 1}`} className="aspect-square w-full" />
                  <a href={mediaUrl(src) ?? src} target="_blank" rel="noreferrer noopener" className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs font-medium text-primary hover:underline">
                    Image {i + 1}{i === 0 ? " (cover)" : ""}
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Not provided: the seller hasn&apos;t added images.</p>
          )}
        </ReviewSection>

        <ReviewSection id="organic" title="Organic claim & certificates" description="Check the certificate before approving an organic claim.">
          {claimsOrganic && !product.documents.some((d) => d.doc_type === "organic" && !d.replaced_at) && (
            <InlineAlert tone="warning" title="Organic claim without a certificate on file">
              The product claims to be organic, but the seller hasn&apos;t uploaded an organic certificate.
            </InlineAlert>
          )}
          <Fields
            items={[
              { label: "Organic claim", value: <StatusBadge domain="organicClaim" value={claim ?? "none"} /> },
              { label: "Certificate ID on this product", value: code(product.certificate_id) },
              { label: "Seller declared organic at registration", value: show(seller?.claims_organic) },
              { label: "Certification body", value: show(seller?.organic_cert_body) },
              { label: "Seller's certificate number", value: code(seller?.organic_cert_number) },
              { label: "Certificate issued", value: show(seller?.organic_cert_issued) },
              { label: "Certificate valid until", value: show(seller?.organic_cert_expires) },
            ]}
          />
          {product.certificate_id && seller?.organic_cert_number && product.certificate_id !== seller.organic_cert_number && (
            <InlineAlert tone="warning" title="Certificate numbers differ">
              The product&apos;s certificate ID doesn&apos;t match the number the seller gave at registration.
            </InlineAlert>
          )}
          <div>
            <h3 className="mb-3 text-sm font-semibold text-foreground">Certificates & compliance documents</h3>
            <DocumentsGrid
              sellerId={product.seller.id}
              documents={product.documents}
              viewable={product.documents_viewable}
              empty="Not provided: the seller hasn't uploaded organic or compliance documents (organic certificate, organic evidence, FSSAI and similar)."
            />
          </div>
        </ReviewSection>

        <ReviewSection id="other" title="Other listing details" description="Anything else the seller saved on this listing, exactly as stored.">
          <OtherAnswers answers={meta} shown={SHOWN_DETAILS} />
        </ReviewSection>

        <ReviewSection id="decision" title="Decision" description="Approve, or reject with a reason that is recorded on the product and in the audit log.">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge domain="approval" value={product.approval_status} />
            {actions}
          </div>
          <Fields
            items={[
              { label: "Reviewed", value: product.reviewed_at ? `${formatDateTime(product.reviewed_at)}${product.reviewed_by ? ` by ${product.reviewed_by}` : ""}` : "Not yet" },
              { label: "Rejection reason", value: show(product.rejection_reason) },
              { label: "Moderation note", value: show(product.moderation_note) },
            ]}
          />
        </ReviewSection>
      </div>
      {confirmDialog}
    </>
  );
}
