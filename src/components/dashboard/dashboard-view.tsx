"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Boxes, ClipboardCheck, IndianRupee, Landmark, PackageCheck, Percent, Receipt, ShoppingCart, Store, Truck, Undo2, Users } from "lucide-react";
import { ApiView, UnclearValue } from "@/components/admin/api-state";
import { Card, NeedsClarification, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { DateRangeFilter, MetricCard } from "@/components/admin/widgets";
import { dashboardApi, ordersApi, productsApi, sellersApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { Unclear, ValueMetric } from "@/lib/api/types";
import { liveRange, type DateRange } from "@/lib/dates";
import { formatDate, formatDateTime, formatINR, formatNumber } from "@/lib/format";
import { OrderTrendChart } from "./order-trend-chart";

function MetricValue({ metric }: { metric: ValueMetric | Unclear }) {
  return metric.status === "value" ? <>{formatNumber(metric.value)}</> : <UnclearValue value={metric} compact />;
}

const reasonOf = (metric: ValueMetric | Unclear) => (metric.status === "value" ? metric.detail ?? undefined : metric.reason);

export function DashboardView() {
  const [range, setRange] = React.useState<DateRange>(() => liveRange("30d"));
  const summary = useApi(() => Promise.all([dashboardApi.get(range), dashboardApi.trend(range)]), [range.from, range.to]);
  const queues = useApi(
    () => Promise.all([sellersApi.list({ status: "pending" }), productsApi.list({ approval: "pending" }), productsApi.inventoryAlerts(), ordersApi.latest(5)]),
    [],
  );

  return (
    <>
      <PageHeader
        title="Marketplace overview"
        description={<p>Live marketplace figures for the selected IST date range. Figures whose formula isn&apos;t agreed are shown as such, never estimated.</p>}
        actions={<DateRangeFilter value={range} onChange={setRange} live />}
      />

      <ApiView state={summary} label="Loading the dashboard…">
        {([m, trend]) => (
          <>
            <h2 className="sr-only">Sales and orders for the selected range</h2>
            {/* 3 + 2 wider cards until 2xl, then one row of five, so the five sales cards never leave a gap. */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6 lg:*:col-span-2 lg:[&>*:nth-child(n+4)]:col-span-3 2xl:grid-cols-5 2xl:*:col-span-1 2xl:[&>*:nth-child(n+4)]:col-span-1">
              <MetricCard label="Total orders" icon={ShoppingCart} value={<MetricValue metric={m.total_orders} />} detail={reasonOf(m.total_orders) ?? "Orders placed in range"} href="/admin/orders" hrefLabel="View orders" />
              <MetricCard label="Gross merchandise value (GMV)" icon={IndianRupee} value={<MetricValue metric={m.gmv} />} detail={reasonOf(m.gmv)} />
              <MetricCard label="Platform commission" icon={Percent} value={<MetricValue metric={m.platform_commission} />} detail={reasonOf(m.platform_commission)} href="/admin/commissions" hrefLabel="Commission rules" />
              <MetricCard
                label="Refunds"
                icon={Undo2}
                value={formatINR(m.refunds.processed_paise)}
                detail={`${m.refunds.processed_count} processed · ${m.refunds.requested_count} requested in range`}
                href="/admin/refunds"
                hrefLabel="View refunds"
              />
              <MetricCard label="Net sales" icon={Receipt} value={<MetricValue metric={m.net_sales} />} detail={reasonOf(m.net_sales)} />
            </div>

            <h2 className="sr-only">Marketplace health</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
              <MetricCard label="Active customers" icon={Users} value={<MetricValue metric={m.active_customers} />} detail={reasonOf(m.active_customers)} href="/admin/customers" hrefLabel="Customers" />
              <MetricCard label="Active sellers" icon={Store} value={<MetricValue metric={m.active_sellers} />} detail={reasonOf(m.active_sellers)} href="/admin/sellers" hrefLabel="Sellers" />
              <MetricCard label="Pending seller approvals" icon={ClipboardCheck} value={m.pending_seller_approvals} detail="Awaiting a decision · current count, not date-filtered" href="/admin/sellers/approvals" hrefLabel="Review applications" />
              <MetricCard label="Pending product approvals" icon={PackageCheck} value={m.pending_product_approvals} detail="Awaiting review · current count, not date-filtered" href="/admin/products/approvals" hrefLabel="Review products" />
              <MetricCard label="Low-stock alerts" icon={Boxes} value={m.low_stock_alerts} detail="At or below the seller's threshold · current, not date-filtered" href="/admin/products?view=low-stock" hrefLabel="View alerts" />
              <MetricCard
                label="Delivery performance"
                icon={Truck}
                value={m.delivery.total ? `${m.delivery.delivered} of ${m.delivery.total}` : "0"}
                detail="Seller orders delivered of those placed in range. A KPI formula (e.g. on-time rate) is not specified."
                href="/admin/delivery"
                hrefLabel="Delivery setup"
              />
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-3">
              <Card title="Order trend" description={`${formatDate(m.range_from)} – ${formatDate(m.range_to)} · sum of order totals is not GMV`} className="xl:col-span-2">
                <OrderTrendChart points={trend.map((p) => ({ day: p.day, orders: p.orders, valuePaise: p.value_paise }))} />
              </Card>
              <Card title="Delivery status" description="Seller orders from orders placed in range">
                <ul className="space-y-3">
                  {[
                    { label: "Delivered", value: m.delivery.delivered, domain: "delivered" },
                    { label: "In progress", value: m.delivery.in_progress, domain: "dispatched" },
                    { label: "Cancelled", value: m.delivery.cancelled, domain: "cancelled" },
                  ].map((row) => (
                    <li key={row.label} className="flex items-center justify-between gap-3 rounded-xl bg-soft px-3.5 py-3">
                      <span className="flex items-center gap-2">
                        <StatusBadge domain="fulfilment" value={row.domain} />
                        {row.label === "In progress" && <span className="text-xs text-muted-foreground">pending, accepted, packed or shipped</span>}
                      </span>
                      <span className="sr-only">{row.label}:</span>
                      <span className="text-lg font-semibold text-foreground tabular-nums">{row.value}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4">
                  <NeedsClarification refId="Q-DELIVERY-KPI">The definition of “delivery performance” (on-time rate, slot adherence, failed attempts) is not specified, so only status counts are shown.</NeedsClarification>
                </div>
              </Card>
            </div>
          </>
        )}
      </ApiView>

      <ApiView state={queues} label="Loading work queues…">
        {([pendingSellers, pendingProducts, alerts, latest]) => (
          <>
            <div className="mt-6 grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
              <SummaryList
                title="Seller applications"
                href="/admin/sellers/approvals"
                empty="No pending applications."
                items={pendingSellers.items.map((s) => ({
                  id: s.id,
                  primary: s.shop_name ?? "Unnamed shop",
                  secondary: `${s.city ?? "City not given"} · applied ${formatDate(s.applied_at)}`,
                  badge: <StatusBadge domain="apiSeller" value={s.status} />,
                }))}
              />
              <SummaryList
                title="Products awaiting review"
                href="/admin/products/approvals"
                empty="No products awaiting review."
                items={pendingProducts.items.map((p) => ({
                  id: p.id,
                  primary: p.title,
                  secondary: `${p.seller.shop_name ?? "Unknown seller"} · submitted ${formatDate(p.submitted_at)}`,
                  badge: <StatusBadge domain="approval" value={p.approval_status} />,
                }))}
              />
              <SummaryList
                title="Low-stock alerts"
                href="/admin/products?view=low-stock"
                empty="Nothing is at or below its low-stock threshold."
                items={alerts.map((a) => ({
                  id: `${a.product_id}-${a.variant_id ?? "product"}`,
                  primary: `${a.title}${a.variant_label ? ` · ${a.variant_label}` : ""}`,
                  secondary: `${a.stock} in stock · threshold ${a.threshold} · ${a.seller.shop_name ?? "Unknown seller"}`,
                  badge: <StatusBadge domain="alert" value="open" />,
                }))}
              />
            </div>

            <Card
              title="Latest orders"
              className="mt-6"
              actions={
                <Link href="/admin/orders" className="inline-flex items-center gap-1 rounded-md text-sm font-medium text-primary hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  All orders <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              }
            >
              {latest.items.length ? (
                <ul className="divide-y divide-border">
                  {latest.items.map((o) => (
                    <li key={o.order_number} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <Link
                          href={`/admin/orders?order=${encodeURIComponent(o.order_number)}`}
                          className="rounded-md font-medium text-primary hover:text-primary-hover hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          {o.order_number}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {o.customer_name ?? "Customer"} · {o.seller_order_count} seller order{o.seller_order_count === 1 ? "" : "s"} · {formatDateTime(o.placed_at)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge domain="apiOrder" value={o.status} />
                        <StatusBadge domain="apiPayment" value={o.payment_status} />
                        <span className="w-20 text-right font-medium tabular-nums">{formatINR(o.total_paise)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No orders yet.</p>
              )}
            </Card>
          </>
        )}
      </ApiView>

      <p className="mt-6 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Landmark className="size-3.5" aria-hidden="true" />
        Settlement and payout figures are on the Settlements page.
      </p>
    </>
  );
}

function SummaryList({ title, href, items, empty }: { title: string; href: string; empty: string; items: { id: string; primary: string; secondary: string; badge: React.ReactNode }[] }) {
  return (
    <Card
      title={title}
      description={`${items.length} open`}
      actions={
        <Link href={href} className="inline-flex items-center gap-1 rounded-md text-sm font-medium text-primary hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          Open <span className="sr-only">{title}</span>
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      }
    >
      {items.length ? (
        <ul className="space-y-2.5">
          {items.slice(0, 4).map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{item.primary}</p>
                <p className="truncate text-xs text-muted-foreground">{item.secondary}</p>
              </div>
              {item.badge}
            </li>
          ))}
          {items.length > 4 && <li className="text-xs text-muted-foreground">+{items.length - 4} more</li>}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
    </Card>
  );
}
