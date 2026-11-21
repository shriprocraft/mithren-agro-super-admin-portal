"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Ban } from "lucide-react";
import { ApiView } from "@/components/admin/api-state";
import { DataTable, RowLink, type Column } from "@/components/admin/data-table";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, DetailList, InlineAlert, LoadingState, PageHeader, SectionTitle, StatusBadge, Timeline } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { DateRangeFilter } from "@/components/admin/widgets";
import { Button } from "@/components/ui/button";
import { Dialog, SheetContent } from "@/components/ui/dialog";
import { auditApi, ordersApi } from "@/lib/api/admin";
import { useApi, type attempt as attemptFn } from "@/lib/api/hooks";
import type { Order, OrderDetail as OrderDetailData } from "@/lib/api/types";
import type { ConfirmOptions } from "@/components/admin/confirm-dialog";
import { liveRange, type DateRange } from "@/lib/dates";
import { formatDateTime, formatINR, humanize } from "@/lib/format";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

export function OrdersView() {
  const { attempt, confirm, confirmDialog } = useAdmin();
  const params = useSearchParams();
  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState(params.get("status") ?? "");
  const [payment, setPayment] = React.useState("");
  const [range, setRange] = React.useState<DateRange>(() => liveRange("all"));
  const [selectedId, setSelectedId] = React.useState<string | null>(params.get("order"));
  const list = useApi(
    () => ordersApi.list({ status: status || undefined, payment_status: payment || undefined, from: range.from, to: range.to }),
    [status, payment, range.from, range.to],
  );
  const rows = (list.data?.items ?? []).filter((o) => matchesSearch(query, [o.order_number, o.customer_name]));

  const columns: Column<Order>[] = [
    {
      key: "id",
      header: "Order",
      sortValue: (o) => o.order_number,
      cell: (o) => (
        <RowLink onClick={() => setSelectedId(o.order_number)} sub={`${o.seller_order_count} seller order${o.seller_order_count === 1 ? "" : "s"} · ${o.item_count} item${o.item_count === 1 ? "" : "s"}`}>
          {o.order_number}
        </RowLink>
      ),
    },
    { key: "placed", header: "Placed", sortValue: (o) => o.placed_at, cell: (o) => <span className="whitespace-nowrap">{formatDateTime(o.placed_at)}</span> },
    { key: "customer", header: "Customer", sortValue: (o) => o.customer_name, cell: (o) => o.customer_name ?? "—" },
    { key: "total", header: "Total", align: "right", sortValue: (o) => o.total_paise, cell: (o) => formatINR(o.total_paise) },
    { key: "status", header: "Status", sortValue: (o) => o.status, cell: (o) => <StatusBadge domain="apiOrder" value={o.status} /> },
    {
      key: "payment",
      header: "Payment",
      sortValue: (o) => o.payment_status,
      cell: (o) => (
        <div className="flex flex-col gap-0.5">
          <StatusBadge domain="apiPayment" value={o.payment_status} />
          <span className="text-xs text-muted-foreground uppercase">{o.payment_method}</span>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Orders"
        description="All marketplace orders with their seller orders (the split by seller), payment, cancellations and refunds. A platform cancellation follows the customer's own rule: only while every seller order is still pending."
      />
      <Card>
        <Toolbar>
          <SearchField label="Search the loaded orders" placeholder="Order number or customer" value={query} onChange={setQuery} />
          <FilterSelect label="Order status" value={status} onChange={setStatus} options={statusOptions("apiOrder")} />
          <FilterSelect label="Payment" value={payment} onChange={setPayment} options={statusOptions("apiPayment")} />
          <DateRangeFilter value={range} onChange={setRange} live />
          <ClearFilters active={Boolean(query || status || payment)} onClear={() => { setQuery(""); setStatus(""); setPayment(""); }} />
        </Toolbar>
        <ApiView state={list} label="Loading orders…">
          {() => <DataTable caption="Orders" rows={rows} columns={columns} getRowId={(o) => o.order_number} initialSort={{ key: "placed", direction: "desc" }} resetKey={`${query}|${status}|${payment}|${range.from}|${range.to}`} minWidth={900} />}
        </ApiView>
      </Card>
      <OrderDrawer orderNumber={selectedId} onClose={() => setSelectedId(null)} onChanged={list.reload} attempt={attempt} confirm={confirm} />
      {confirmDialog}
    </>
  );
}

function OrderDrawer({ orderNumber, onClose, onChanged, attempt, confirm }: { orderNumber: string | null; onClose: () => void; onChanged: () => void; attempt: typeof attemptFn; confirm: (o: ConfirmOptions) => void }) {
  const detail = useApi(() => (orderNumber ? ordersApi.get(orderNumber) : Promise.resolve(null)), [orderNumber]);
  const trail = useApi(() => (orderNumber ? auditApi.list({ target_type: "order", target_id: orderNumber }) : Promise.resolve(null)), [orderNumber]);
  const order = detail.data && detail.data.order_number === orderNumber ? detail.data : null;
  const cancel = (o: OrderDetailData) =>
    confirm({
      title: `Cancel order ${o.order_number}?`,
      description: "The order and its pending seller orders are cancelled by the platform, the stock reservation is released, and the Cash on Delivery payment becomes void. The customer sees it as cancelled by the platform.",
      confirmLabel: "Cancel order",
      tone: "danger",
      reason: { label: "Cancellation reason", placeholder: "e.g. Delivery area unreachable after flooding", hint: "Shown on the order and recorded in the audit log." },
      onConfirm: (reason) =>
        attempt(() => ordersApi.cancel(o.order_number, reason), `Order ${o.order_number} is cancelled.`, () => {
          detail.reload();
          trail.reload();
          onChanged();
        }),
    });
  return (
    <Dialog open={Boolean(orderNumber)} onOpenChange={(o) => !o && onClose()}>
      {orderNumber && (
        <SheetContent title={`Order ${orderNumber}`} description={order ? `Placed ${formatDateTime(order.placed_at)}` : undefined}>
          {order ? (
            <OrderDetail order={order} audit={trail.data?.items ?? []} onCancel={() => cancel(order)} />
          ) : detail.error ? (
            <InlineAlert tone="danger" title="Couldn't load this order">{detail.error}</InlineAlert>
          ) : (
            <LoadingState />
          )}
        </SheetContent>
      )}
    </Dialog>
  );
}

function OrderDetail({ order, audit, onCancel }: { order: OrderDetailData; audit: { id: string; at: string; summary: string; actor_name: string }[]; onCancel: () => void }) {
  const refunded = order.refunds.filter((r) => r.status === "processed").reduce((s, r) => s + r.amount_paise, 0);
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <StatusBadge domain="apiOrder" value={order.status} />
          <StatusBadge domain="apiPayment" value={order.payment_status} />
        </div>
        {order.cancellable && (
          <Button variant="destructive" onClick={onCancel}>
            <Ban aria-hidden="true" />
            Cancel order
          </Button>
        )}
      </div>
      {!order.cancellable && order.status !== "cancelled" && (
        <p className="text-xs text-muted-foreground">This order can&apos;t be cancelled by the platform: a seller has already accepted part of it.</p>
      )}
      {order.status === "cancelled" && (
        <InlineAlert tone="warning" title={`Cancelled by ${order.cancelled_by ?? "—"}`}>
          {order.cancel_reason ?? "No reason recorded"}
          {order.cancelled_at && <> · {formatDateTime(order.cancelled_at)}</>}
        </InlineAlert>
      )}
      <DetailList
        items={[
          { label: "Customer", value: <Link href="/admin/customers" className="text-primary hover:underline">{order.customer_name ?? order.customer_id}</Link> },
          { label: "Deliver to (masked)", value: `${order.delivery.name ?? "—"} · ${order.delivery.mobile ?? "—"}` },
          { label: "Delivery area", value: `${order.delivery.city}, ${order.delivery.state} ${order.delivery.pincode}` },
          { label: "Payment method", value: order.payment_method.toUpperCase() },
          { label: "Items subtotal", value: formatINR(order.subtotal_paise) },
          { label: "Charges (delivery and others)", value: formatINR(order.charges_paise) },
          { label: "Order total", value: <span className="font-semibold">{formatINR(order.total_paise)}</span> },
          { label: "Refunded (processed)", value: formatINR(refunded) },
        ]}
      />

      <section>
        <SectionTitle>Items ({order.lines.length})</SectionTitle>
        <div className="relative overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[420px] text-sm">
            <caption className="sr-only">Order items</caption>
            <thead className="bg-secondary/70 text-left text-[13px] font-semibold text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2">Item</th>
                <th scope="col" className="px-3 py-2 text-right">Quantity</th>
                <th scope="col" className="px-3 py-2 text-right">Line total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {order.lines.map((line, i) => (
                <tr key={`${line.product_id ?? line.name}-${i}`}>
                  <td className="px-3 py-2">
                    {line.name} <span className="text-muted-foreground">· {line.unit}</span>
                    {line.kind !== "product" && <span className="ml-1 text-xs text-muted-foreground">({humanize(line.kind)})</span>}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap text-muted-foreground tabular-nums">{line.quantity} × {formatINR(line.unit_price_paise)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatINR(line.line_total_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <SectionTitle>Seller orders ({order.seller_orders.length})</SectionTitle>
        <ul className="space-y-2">
          {order.seller_orders.map((s) => (
            <li key={s.order_number} className="rounded-xl border border-border px-3.5 py-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{s.order_number}</p>
                  <Link href={`/admin/sellers?seller=${s.seller_id}`} className="text-xs text-primary hover:underline">{s.shop_name ?? s.seller_id}</Link>
                </div>
                <StatusBadge domain="apiSellerOrder" value={s.status} />
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {s.item_count} item{s.item_count === 1 ? "" : "s"} · {formatINR(s.subtotal_paise)}
                {s.cancel_reason ? ` · ${s.cancel_reason}` : ""}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionTitle>Refunds ({order.refunds.length})</SectionTitle>
        {order.refunds.length ? (
          <ul className="space-y-2">
            {order.refunds.map((r) => (
              <li key={r.id} className="rounded-xl border border-border px-3.5 py-2.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/admin/refunds?refund=${r.id}`} className="font-medium text-primary hover:underline">{formatINR(r.amount_paise)}</Link>
                  <StatusBadge domain="apiRefund" value={r.status} />
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {r.seller_order_number ?? "Whole order"} · {r.reason}
                  {r.reference ? ` · ${r.reference}` : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No refunds. Record one on the <Link href="/admin/refunds" className="text-primary hover:underline">Refunds</Link> page once the order is paid.</p>
        )}
      </section>

      <section>
        <SectionTitle>Order timeline</SectionTitle>
        <Timeline items={[...order.events].reverse().map((e) => ({ at: formatDateTime(e.at), title: <>{humanize(e.status)}{e.note && <span className="text-muted-foreground"> — {e.note}</span>}</>, meta: humanize(e.actor) }))} />
      </section>
      <section>
        <SectionTitle>Admin audit trail</SectionTitle>
        {audit.length ? (
          <Timeline items={audit.map((a) => ({ at: formatDateTime(a.at), title: a.summary, meta: a.actor_name }))} />
        ) : (
          <p className="text-sm text-muted-foreground">No administrative actions recorded for this order.</p>
        )}
      </section>
    </div>
  );
}
