"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PackageCheck } from "lucide-react";
import { ApiImage } from "@/components/admin/api-image";
import { ApiView } from "@/components/admin/api-state";
import { DataTable, RowLink, type Column } from "@/components/admin/data-table";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Badge, Card, EmptyState, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { productsApi } from "@/lib/api/admin";
import { useApi, type ApiState } from "@/lib/api/hooks";
import type { InventoryAlert, Product } from "@/lib/api/types";
import { formatDate, formatINR } from "@/lib/format";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";
import { ProductDetailDrawer } from "./product-detail";

const categoryName = (p: Product) => p.catalog_category?.name ?? p.category;

export function ProductsView({ mode }: { mode: "all" | "approvals" }) {
  const { attempt, confirm, confirmDialog } = useAdmin();
  const params = useSearchParams();
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [approval, setApproval] = React.useState(mode === "approvals" ? "pending" : "");
  const [listing, setListing] = React.useState("");
  const [seller, setSeller] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(params.get("product"));
  const view = mode === "all" ? (params.get("view") ?? "catalogue") : "catalogue";
  const list = useApi(() => productsApi.list(), []);
  const alerts = useApi(() => (mode === "all" ? productsApi.inventoryAlerts() : Promise.resolve([] as InventoryAlert[])), [mode]);
  const products = React.useMemo(() => list.data?.items ?? [], [list.data]);

  const rows = products.filter(
    (p) =>
      (!category || categoryName(p) === category) &&
      (!approval || p.approval_status === approval) &&
      (!listing || (p.approval_status === "approved" && p.listing_status === listing)) &&
      (!seller || p.seller.id === seller) &&
      matchesSearch(query, [p.title, p.id, p.seller.shop_name, p.category]),
  );
  const categories = [...new Set(products.map(categoryName))].sort();
  const sellers = [...new Map(products.map((p) => [p.seller.id, p.seller.shop_name ?? p.seller.id])).entries()].sort((a, b) => a[1].localeCompare(b[1]));

  const productCell = (p: Product) => (
    <div className="flex items-center gap-3">
      <ApiImage src={p.image} alt="" className="size-10 shrink-0 rounded-lg border border-border" />
      <RowLink onClick={() => setSelectedId(p.id)} sub={`${p.variant_count} option${p.variant_count === 1 ? "" : "s"}`}>{p.title}</RowLink>
    </div>
  );

  const columns: Column<Product>[] =
    mode === "approvals"
      ? [
          { key: "name", header: "Product", sortValue: (p) => p.title, cell: productCell },
          { key: "seller", header: "Seller", sortValue: (p) => p.seller.shop_name, cell: (p) => p.seller.shop_name ?? "—" },
          { key: "category", header: "Category", sortValue: categoryName, cell: categoryName },
          { key: "submitted", header: "Submitted", sortValue: (p) => p.submitted_at, cell: (p) => formatDate(p.submitted_at) },
          { key: "status", header: "Status", sortValue: (p) => p.approval_status, cell: (p) => <StatusBadge domain="approval" value={p.approval_status} /> },
          {
            key: "review",
            header: "Review",
            srOnlyHeader: true,
            align: "right",
            cell: (p) => (
              <button type="button" onClick={() => setSelectedId(p.id)} className={buttonVariants({ size: "sm", variant: p.approval_status === "pending" ? "default" : "outline" })}>
                {p.approval_status === "pending" ? "Review" : "View"}
                <span className="sr-only"> {p.title}</span>
              </button>
            ),
          },
        ]
      : [
          { key: "name", header: "Product", sortValue: (p) => p.title, cell: productCell },
          { key: "category", header: "Category", sortValue: categoryName, cell: categoryName },
          { key: "seller", header: "Seller", sortValue: (p) => p.seller.shop_name, cell: (p) => p.seller.shop_name ?? "—" },
          { key: "price", header: "Price", align: "right", sortValue: (p) => p.price_paise, cell: (p) => formatINR(p.price_paise) },
          { key: "stock", header: "Stock", align: "right", sortValue: (p) => p.stock, cell: (p) => p.stock },
          {
            key: "status",
            header: "Status",
            sortValue: (p) => `${p.approval_status}-${p.listing_status}`,
            cell: (p) => (
              <div className="flex flex-wrap gap-1">
                {p.approval_status === "approved" ? <StatusBadge domain="listing" value={p.listing_status} /> : <StatusBadge domain="approval" value={p.approval_status} />}
                {!p.seller_listed && <Badge tone="neutral" icon={false}>Hidden by seller</Badge>}
              </div>
            ),
          },
        ];

  const filtersActive = Boolean(query || category || listing || seller || approval !== (mode === "approvals" ? "pending" : ""));
  const clear = () => { setQuery(""); setCategory(""); setListing(""); setSeller(""); setApproval(mode === "approvals" ? "pending" : ""); };
  const toolbar = (
    <Toolbar>
      <SearchField label="Search products" placeholder="Name, ID, category or seller" value={query} onChange={setQuery} />
      <FilterSelect label="Category" value={category} onChange={setCategory} options={categories.map((c) => ({ value: c, label: c }))} />
      <FilterSelect label="Approval" value={approval} onChange={setApproval} options={statusOptions("approval")} />
      {mode === "all" && <FilterSelect label="Listing" value={listing} onChange={setListing} options={statusOptions("listing")} />}
      <FilterSelect label="Seller" value={seller} onChange={setSeller} options={sellers.map(([value, label]) => ({ value, label }))} />
      <ClearFilters active={filtersActive} onClear={clear} />
    </Toolbar>
  );
  const table = (
    <ApiView state={list} label="Loading products…">
      {() =>
        mode === "approvals" && approval === "pending" && !rows.length && !filtersActive ? (
          <EmptyState icon={PackageCheck} title="Approval queue is empty" description="No products are awaiting review." />
        ) : (
          <DataTable
            caption={mode === "approvals" ? "Product approval queue" : "Product catalogue"}
            rows={rows}
            columns={columns}
            getRowId={(p) => p.id}
            initialSort={mode === "approvals" ? { key: "submitted", direction: "asc" } : { key: "name", direction: "asc" }}
            resetKey={`${query}|${category}|${approval}|${listing}|${seller}`}
          />
        )
      }
    </ApiView>
  );
  const changed = () => {
    list.reload();
    alerts.reload();
  };

  return (
    <>
      <PageHeader
        title={mode === "approvals" ? "Product approvals" : "Products"}
        description={
          mode === "approvals"
            ? "Review submitted listings (images, options, seller), then approve or reject. A product shows on the storefront only when you approve it and the seller lists it."
            : "The marketplace catalogue with stock, approval and listing moderation, and low-stock alerts."
        }
        actions={
          mode === "all" ? (
            <Link href="/admin/products/approvals" className={buttonVariants({ variant: "outline" })}>
              <PackageCheck aria-hidden="true" />
              Approval queue ({products.filter((p) => p.approval_status === "pending").length})
            </Link>
          ) : undefined
        }
      />
      {mode === "approvals" ? (
        <Card>
          {toolbar}
          {table}
        </Card>
      ) : (
        <Tabs value={view} onValueChange={(v) => router.replace(v === "catalogue" ? "/admin/products" : `/admin/products?view=${v}`, { scroll: false })}>
          <TabsList aria-label="Product views">
            <TabsTrigger value="catalogue">Catalogue</TabsTrigger>
            <TabsTrigger value="low-stock">Low-stock alerts ({alerts.data?.length ?? "…"})</TabsTrigger>
          </TabsList>
          <TabsContent value="catalogue">
            <Card>
              {toolbar}
              {table}
            </Card>
          </TabsContent>
          <TabsContent value="low-stock">
            <AlertsTab state={alerts} onOpen={setSelectedId} />
          </TabsContent>
        </Tabs>
      )}
      <ProductDetailDrawer productId={selectedId} onClose={() => setSelectedId(null)} onChanged={changed} attempt={attempt} confirm={confirm} />
      {confirmDialog}
    </>
  );
}

function AlertsTab({ state, onOpen }: { state: ApiState<InventoryAlert[]>; onOpen: (id: string) => void }) {
  const [seller, setSeller] = React.useState("");
  const [stock, setStock] = React.useState("");
  const alerts = state.data ?? [];
  const rows = alerts.filter((a) => (!seller || a.seller.id === seller) && (stock !== "out" || a.stock === 0) && (stock !== "in" || a.stock > 0));
  const sellers = [...new Map(alerts.map((a) => [a.seller.id, a.seller.shop_name ?? a.seller.id])).entries()];
  const columns: Column<InventoryAlert>[] = [
    { key: "product", header: "Product", sortValue: (a) => a.title, cell: (a) => <RowLink onClick={() => onOpen(a.product_id)} sub={a.seller.shop_name ?? undefined}>{a.title}</RowLink> },
    { key: "variant", header: "Option", cell: (a) => a.variant_label ?? "Whole product" },
    { key: "stock", header: "Current stock", align: "right", sortValue: (a) => a.stock, cell: (a) => a.stock },
    { key: "threshold", header: "Threshold", align: "right", sortValue: (a) => a.threshold, cell: (a) => a.threshold },
  ];
  return (
    <Card title="Low-stock alerts" description="Approved products or options at or below the low-stock threshold the seller set in the Seller Portal.">
      <Toolbar>
        <FilterSelect label="Seller" value={seller} onChange={setSeller} options={sellers.map(([value, label]) => ({ value, label }))} />
        <FilterSelect label="Current stock" value={stock} onChange={setStock} options={[{ value: "out", label: "Out of stock" }, { value: "in", label: "Still in stock" }]} allLabel="Any" />
        <ClearFilters active={Boolean(seller || stock)} onClear={() => { setSeller(""); setStock(""); }} />
      </Toolbar>
      <ApiView state={state} label="Loading alerts…">
        {() => (
          <DataTable
            caption="Low-stock alerts"
            rows={rows}
            columns={columns}
            getRowId={(a) => `${a.product_id}-${a.variant_id ?? "product"}`}
            initialSort={{ key: "stock", direction: "asc" }}
            resetKey={`${seller}|${stock}`}
            emptyTitle="No alerts"
            emptyDescription="Nothing is at or below its low-stock threshold."
          />
        )}
      </ApiView>
    </Card>
  );
}
