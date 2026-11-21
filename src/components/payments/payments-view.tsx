"use client";

import * as React from "react";
import Link from "next/link";
import { Banknote, Clock, CreditCard, Undo2 } from "lucide-react";
import { ApiView } from "@/components/admin/api-state";
import { DataTable, type Column } from "@/components/admin/data-table";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, InlineAlert, NeedsClarification, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { DateRangeFilter, MetricCard } from "@/components/admin/widgets";
import { ordersApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { Payment } from "@/lib/api/types";
import { liveRange, type DateRange } from "@/lib/dates";
import { formatDateTime, formatINR } from "@/lib/format";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

export function PaymentsView() {
  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [range, setRange] = React.useState<DateRange>(() => liveRange("all"));
  const list = useApi(() => ordersApi.payments({ payment_status: status || undefined, from: range.from, to: range.to }), [status, range.from, range.to]);
  const payments = list.data?.items ?? [];
  const rows = payments.filter((p) => matchesSearch(query, [p.order_number, p.customer_name]));
  const pending = payments.filter((p) => p.payment_status === "pending");
  const paid = payments.filter((p) => p.payment_status === "paid");
  const refundRequested = payments.reduce((s, p) => s + p.refund_requested_paise, 0);

  const columns: Column<Payment>[] = [
    { key: "order", header: "Order", sortValue: (p) => p.order_number, cell: (p) => <Link href={`/admin/orders?order=${encodeURIComponent(p.order_number)}`} className="font-medium text-primary hover:underline">{p.order_number}</Link> },
    { key: "placed", header: "Placed", sortValue: (p) => p.placed_at, cell: (p) => <span className="whitespace-nowrap">{formatDateTime(p.placed_at)}</span> },
    { key: "customer", header: "Customer", sortValue: (p) => p.customer_name, cell: (p) => p.customer_name ?? "—" },
    { key: "method", header: "Method", sortValue: (p) => p.method, cell: (p) => p.method.toUpperCase() },
    { key: "amount", header: "Amount", align: "right", sortValue: (p) => p.amount_paise, cell: (p) => formatINR(p.amount_paise) },
    { key: "status", header: "Status", sortValue: (p) => p.payment_status, cell: (p) => <StatusBadge domain="apiPayment" value={p.payment_status} /> },
    {
      key: "refunds",
      header: "Refunds (requested / processed)",
      align: "right",
      sortValue: (p) => p.refund_requested_paise,
      cell: (p) => (p.refund_requested_paise ? <span className="tabular-nums">{formatINR(p.refund_requested_paise)} / {formatINR(p.refund_processed_paise)}</span> : <span className="text-muted-foreground">—</span>),
    },
  ];

  return (
    <>
      <PageHeader title="Payments" description="One payment per order. Cash on Delivery is the only payment method, so there are no gateway attempts, webhooks or gateway reconciliation to show." />
      <InlineAlert tone="info" title="No payment gateway" className="mb-5">
        Payments are collected in cash at delivery. Refunds are paid outside the platform and recorded on the <Link href="/admin/refunds" className="text-primary hover:underline">Refunds</Link> page.
      </InlineAlert>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Payments in range" icon={CreditCard} value={list.data?.total ?? "…"} />
        <MetricCard label="Awaiting cash collection" icon={Clock} value={pending.length} detail="Payment pending" />
        <MetricCard label="Collected" icon={Banknote} value={formatINR(paid.reduce((s, p) => s + p.amount_paise, 0))} detail={`${paid.length} paid order${paid.length === 1 ? "" : "s"}`} />
        <MetricCard label="Refunds requested" icon={Undo2} value={formatINR(refundRequested)} href="/admin/refunds" hrefLabel="Refunds" />
      </div>
      <Card>
        <Toolbar>
          <SearchField label="Search the loaded payments" placeholder="Order number or customer" value={query} onChange={setQuery} />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={statusOptions("apiPayment")} />
          <DateRangeFilter value={range} onChange={setRange} live />
          <ClearFilters active={Boolean(query || status)} onClear={() => { setQuery(""); setStatus(""); }} />
        </Toolbar>
        <ApiView state={list} label="Loading payments…">
          {() => <DataTable caption="Payments" rows={rows} columns={columns} getRowId={(p) => p.order_number} initialSort={{ key: "placed", direction: "desc" }} resetKey={`${query}|${status}|${range.from}|${range.to}`} minWidth={900} />}
        </ApiView>
      </Card>
      <div className="mt-6">
        <NeedsClarification refId="Q-REFUND-STATE">Whether a processed refund should change an order&apos;s payment status (for example to Refunded) is not decided, so payment statuses are left as they are.</NeedsClarification>
      </div>
    </>
  );
}
