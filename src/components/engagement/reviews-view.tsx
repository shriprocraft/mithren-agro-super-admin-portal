"use client";

import * as React from "react";
import { Flag, Star } from "lucide-react";
import { ApiView } from "@/components/admin/api-state";
import { DataTable, RowLink, type Column } from "@/components/admin/data-table";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Badge, Card, DetailList, InlineAlert, NeedsClarification, PageHeader, SectionTitle, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { Button } from "@/components/ui/button";
import { Dialog, SheetContent } from "@/components/ui/dialog";
import { reviewsApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { Review } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

const openReport = (r: Review) => Boolean(r.report?.open);
const heading = (r: Review) => r.title || (r.body ? `${r.body.slice(0, 60)}${r.body.length > 60 ? "…" : ""}` : `${r.rating}-star review`);

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`size-3.5 ${i <= rating ? "fill-highlight text-warning" : "text-border"}`} aria-hidden="true" />
      ))}
    </span>
  );
}

export function ReviewsView() {
  const { attempt, confirm, confirmDialog } = useAdmin();
  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [reported, setReported] = React.useState("");
  const [rating, setRating] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const list = useApi(() => reviewsApi.list({ status: status || undefined, reported: reported === "open" ? true : undefined }), [status, reported]);
  const reviews = list.data?.items ?? [];
  const selected = reviews.find((r) => r.id === selectedId);
  const rows = reviews.filter(
    (r) => (!rating || String(r.rating) === rating) && (reported !== "none" || !r.report) && matchesSearch(query, [r.title, r.body, r.id, r.product.title, r.customer_name, r.seller.shop_name]),
  );

  const hide = (r: Review) =>
    confirm({
      title: "Hide this review?",
      description: "The review is removed from the product page. The reviewer is not notified. The Seller Portal sees it as hidden too.",
      confirmLabel: "Hide review",
      tone: "danger",
      reason: { label: "Moderation reason", placeholder: "e.g. Abusive language" },
      onConfirm: (reason) => attempt(() => reviewsApi.hide(r.id, reason), "The review is hidden.", list.reload),
    });
  const restore = (r: Review) =>
    confirm({
      title: "Publish this review again?",
      description: "The review shows on the product page again.",
      confirmLabel: "Restore review",
      onConfirm: () => attempt(() => reviewsApi.restore(r.id), "The review is published again.", list.reload),
    });
  const dismiss = (r: Review) =>
    confirm({
      title: "Dismiss the report on this review?",
      description: "The report is closed and kept on record, and the review stays published.",
      confirmLabel: "Dismiss report",
      onConfirm: () => attempt(() => reviewsApi.dismissReports(r.id), "The report is dismissed.", list.reload),
    });

  const columns: Column<Review>[] = [
    { key: "title", header: "Review", sortValue: heading, cell: (r) => <RowLink onClick={() => setSelectedId(r.id)} sub={<span className="line-clamp-1 max-w-[18rem]">{r.body ?? ""}</span>}>{heading(r)}</RowLink> },
    { key: "product", header: "Product", sortValue: (r) => r.product.title, cell: (r) => <div><p>{r.product.title}</p><p className="text-xs text-muted-foreground">{r.seller.shop_name ?? ""}</p></div> },
    { key: "rating", header: "Rating", sortValue: (r) => r.rating, cell: (r) => <Stars rating={r.rating} /> },
    { key: "date", header: "Posted", sortValue: (r) => r.created_at, cell: (r) => formatDate(r.created_at) },
    {
      key: "reports",
      header: "Report",
      sortValue: (r) => (openReport(r) ? 1 : 0),
      cell: (r) =>
        openReport(r) ? (
          <Badge tone="warning">
            <Flag className="inline size-3" aria-hidden="true" /> Open
          </Badge>
        ) : r.report ? (
          <span className="text-xs text-muted-foreground">Dismissed</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    { key: "status", header: "Status", sortValue: (r) => r.status, cell: (r) => <StatusBadge domain="review" value={r.status} /> },
  ];

  return (
    <>
      <PageHeader title="Reviews" description="Product reviews, reports on reviews, and moderation. Open reports are listed first." />
      <Card>
        <Toolbar>
          <SearchField label="Search reviews" placeholder="Title, text, product, seller or reviewer" value={query} onChange={setQuery} />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={statusOptions("review")} />
          <FilterSelect label="Reports" value={reported} onChange={setReported} options={[{ value: "open", label: "Has an open report" }, { value: "none", label: "Never reported" }]} allLabel="Any" />
          <FilterSelect label="Rating" value={rating} onChange={setRating} options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? "s" : ""}` }))} />
          <ClearFilters active={Boolean(query || status || reported || rating)} onClear={() => { setQuery(""); setStatus(""); setReported(""); setRating(""); }} />
        </Toolbar>
        <ApiView state={list} label="Loading reviews…">
          {() => <DataTable caption="Reviews" rows={rows} columns={columns} getRowId={(r) => r.id} initialSort={{ key: "reports", direction: "desc" }} resetKey={`${query}|${status}|${reported}|${rating}`} minWidth={860} emptyTitle="No reviews" />}
        </ApiView>
      </Card>
      <div className="mt-6">
        <NeedsClarification refId="Q-REVIEW-POLICY">The moderation policy (what must be hidden), automated abuse prevention and how ratings feed seller and product scores are not specified. The page surfaces reports and lets an administrator decide.</NeedsClarification>
      </div>
      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelectedId(null)}>
        {selected && (
          <SheetContent title={heading(selected)} description={selected.product.title}>
            <div className="grid gap-5">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge domain="review" value={selected.status} />
                <Stars rating={selected.rating} />
              </div>
              {selected.status === "hidden" && (
                <InlineAlert tone="warning" title="Hidden">
                  {selected.hidden_reason ?? "Hidden by the seller or an administrator."}
                  {selected.moderated_at && <span className="mt-1 block text-xs text-muted-foreground">{selected.moderated_by ?? "An administrator"} · {formatDateTime(selected.moderated_at)}</span>}
                </InlineAlert>
              )}
              {selected.body && <blockquote className="rounded-2xl bg-soft px-4 py-3 text-sm leading-relaxed">{selected.body}</blockquote>}
              <DetailList
                items={[
                  { label: "Reviewer", value: selected.customer_name },
                  { label: "Posted", value: formatDateTime(selected.created_at) },
                  { label: "Product", value: selected.product.title },
                  { label: "Seller", value: selected.seller.shop_name ?? "—" },
                  ...(selected.seller_reply ? [{ label: "Seller reply", value: selected.seller_reply }] : []),
                ]}
              />
              <section>
                <SectionTitle>Report</SectionTitle>
                {selected.report ? (
                  <div className="rounded-xl border border-border px-3.5 py-2.5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{selected.report.reason}</span>
                      <StatusBadge domain="report" value={selected.report.open ? "open" : "dismissed"} />
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Reported {formatDate(selected.report.reported_at)}
                      {selected.report.note ? ` · ${selected.report.note}` : ""}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Never reported.</p>
                )}
              </section>
              <div className="flex flex-wrap gap-2">
                {selected.status === "published" ? (
                  <Button variant="destructive" onClick={() => hide(selected)}>Hide review</Button>
                ) : (
                  <Button variant="outline" onClick={() => restore(selected)}>Restore review</Button>
                )}
                {openReport(selected) && <Button variant="ghost" onClick={() => dismiss(selected)}>Dismiss report</Button>}
              </div>
            </div>
          </SheetContent>
        )}
      </Dialog>
      {confirmDialog}
    </>
  );
}
