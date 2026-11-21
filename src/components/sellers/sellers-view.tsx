"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ClipboardCheck } from "lucide-react";
import { ApiView } from "@/components/admin/api-state";
import { DataTable, RowLink, type Column } from "@/components/admin/data-table";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { buttonVariants } from "@/components/ui/button";
import { sellersApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { Seller } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";
import { SellerDetailDrawer } from "./seller-detail";

export function SellersView({ mode }: { mode: "all" | "approvals" }) {
  const { attempt, confirm, confirmDialog } = useAdmin();
  const params = useSearchParams();
  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState(mode === "approvals" ? "pending" : "");
  const [state, setState] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(params.get("seller"));
  const list = useApi(() => sellersApi.list(), []);
  const sellers = React.useMemo(() => list.data?.items ?? [], [list.data]);

  const rows = sellers.filter(
    (s) =>
      (mode === "all" || ["pending", "rejected"].includes(s.status)) &&
      (!status || s.status === status) &&
      (!state || s.state === state) &&
      matchesSearch(query, [s.shop_name, s.owner_name, s.id, s.city, s.state]),
  );
  const pendingCount = sellers.filter((s) => s.status === "pending").length;
  const name = (s: Seller) => s.shop_name ?? "Unnamed shop";
  const where = (s: Seller) => [s.city, s.state].filter(Boolean).join(", ") || "Location not given";

  const columns: Column<Seller>[] =
    mode === "approvals"
      ? [
          { key: "name", header: "Applicant", sortValue: (s) => s.shop_name, cell: (s) => <RowLink onClick={() => setSelectedId(s.id)} sub={where(s)}>{name(s)}</RowLink> },
          { key: "owner", header: "Owner", sortValue: (s) => s.owner_name, cell: (s) => s.owner_name ?? "—" },
          { key: "applied", header: "Applied", sortValue: (s) => s.applied_at, cell: (s) => formatDate(s.applied_at) },
          { key: "products", header: "Products", align: "right", sortValue: (s) => s.product_count, cell: (s) => s.product_count },
          { key: "status", header: "Status", sortValue: (s) => s.status, cell: (s) => <StatusBadge domain="apiSeller" value={s.status} /> },
          {
            key: "review",
            header: "Review",
            srOnlyHeader: true,
            align: "right",
            cell: (s) => (
              <button type="button" onClick={() => setSelectedId(s.id)} className={buttonVariants({ size: "sm", variant: s.status === "pending" ? "default" : "outline" })}>
                {s.status === "pending" ? "Review" : "View"}
                <span className="sr-only"> {name(s)}</span>
              </button>
            ),
          },
        ]
      : [
          { key: "name", header: "Seller", sortValue: (s) => s.shop_name, cell: (s) => <RowLink onClick={() => setSelectedId(s.id)} sub={s.owner_name ?? s.id}>{name(s)}</RowLink> },
          { key: "location", header: "Location", sortValue: (s) => s.city, cell: where },
          { key: "products", header: "Products", align: "right", sortValue: (s) => s.product_count, cell: (s) => s.product_count },
          { key: "applied", header: "Applied", sortValue: (s) => s.applied_at, cell: (s) => formatDate(s.applied_at) },
          { key: "changed", header: "Status since", sortValue: (s) => s.status_changed_at, cell: (s) => formatDate(s.status_changed_at) },
          { key: "status", header: "Status", sortValue: (s) => s.status, cell: (s) => <StatusBadge domain="apiSeller" value={s.status} /> },
        ];

  return (
    <>
      <PageHeader
        title={mode === "approvals" ? "Seller approvals" : "Sellers"}
        description={
          mode === "approvals"
            ? "Review seller applications, then approve or reject with a reason. Every decision is recorded in the seller's status history and the audit log."
            : "All marketplace sellers with their status and products. Suspend or reinstate from a seller's details."
        }
        actions={
          mode === "all" ? (
            <Link href="/admin/sellers/approvals" className={buttonVariants({ variant: "outline" })}>
              <ClipboardCheck aria-hidden="true" />
              Applications ({pendingCount} pending)
            </Link>
          ) : undefined
        }
      />
      <Card>
        <Toolbar>
          <SearchField label="Search sellers" placeholder="Shop, owner, city or ID" value={query} onChange={setQuery} />
          <FilterSelect
            label="Status"
            value={status}
            onChange={setStatus}
            options={mode === "approvals" ? statusOptions("apiSeller").filter((o) => ["pending", "rejected"].includes(o.value)) : statusOptions("apiSeller")}
          />
          <FilterSelect label="State" value={state} onChange={setState} options={[...new Set(sellers.map((s) => s.state).filter((v): v is string => Boolean(v)))].sort().map((v) => ({ value: v, label: v }))} />
          <ClearFilters active={Boolean(query || state || status !== (mode === "approvals" ? "pending" : ""))} onClear={() => { setQuery(""); setState(""); setStatus(mode === "approvals" ? "pending" : ""); }} />
        </Toolbar>
        <ApiView state={list} label="Loading sellers…">
          {() =>
            mode === "approvals" && status === "pending" && !rows.length && !query ? (
              <EmptyState icon={ClipboardCheck} title="No pending applications" description="Every seller application has a decision. New applications will appear here." />
            ) : (
              <DataTable
                caption={mode === "approvals" ? "Seller applications" : "Sellers"}
                rows={rows}
                columns={columns}
                getRowId={(s) => s.id}
                initialSort={mode === "approvals" ? { key: "applied", direction: "asc" } : { key: "name", direction: "asc" }}
                resetKey={`${query}|${status}|${state}`}
              />
            )
          }
        </ApiView>
      </Card>
      <SellerDetailDrawer sellerId={selectedId} onClose={() => setSelectedId(null)} onChanged={list.reload} attempt={attempt} confirm={confirm} />
      {confirmDialog}
    </>
  );
}
