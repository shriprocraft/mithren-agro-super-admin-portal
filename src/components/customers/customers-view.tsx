"use client";

import * as React from "react";
import Link from "next/link";
import { Ban, ShieldCheck } from "lucide-react";
import { ApiView } from "@/components/admin/api-state";
import { DataTable, RowLink, type Column } from "@/components/admin/data-table";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, DetailList, InlineAlert, LoadingState, PageHeader, SectionTitle, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { Button } from "@/components/ui/button";
import { Dialog, SheetContent } from "@/components/ui/dialog";
import { customersApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { Customer, CustomerDetail as CustomerDetailData } from "@/lib/api/types";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

export function CustomersView() {
  const { attempt, confirm, confirmDialog } = useAdmin();
  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [city, setCity] = React.useState("");
  const [orders, setOrders] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const list = useApi(() => customersApi.list({ status: status === "active" || status === "restricted" ? status : undefined }), [status]);
  const detail = useApi(() => (selectedId ? customersApi.get(selectedId) : Promise.resolve(null)), [selectedId]);
  const customers = React.useMemo(() => list.data?.items ?? [], [list.data]);
  const cities = [...new Set(customers.map((c) => c.city).filter((c): c is string => Boolean(c)))].sort();

  // Search uses name, id and city only: contact details are masked and not searchable.
  const rows = customers.filter((c) => {
    if (orders === "with" && !c.order_count) return false;
    if (orders === "none" && c.order_count) return false;
    return (!status || c.status === status) && (!city || c.city === city) && matchesSearch(query, [c.name, c.id, c.city]);
  });

  const columns: Column<Customer>[] = [
    { key: "name", header: "Customer", sortValue: (c) => c.name, cell: (c) => <RowLink onClick={() => setSelectedId(c.id)} sub={c.id}>{c.name ?? "Name not given"}</RowLink> },
    { key: "contact", header: "Contact (masked)", cell: (c) => <span className="text-muted-foreground">{c.email ?? c.phone ?? "—"}</span> },
    { key: "city", header: "City", sortValue: (c) => c.city, cell: (c) => c.city ?? "—" },
    { key: "joined", header: "Joined", sortValue: (c) => c.joined_at, cell: (c) => formatDate(c.joined_at) },
    { key: "orders", header: "Orders", align: "right", sortValue: (c) => c.order_count, cell: (c) => c.order_count },
    { key: "status", header: "Status", sortValue: (c) => c.status, cell: (c) => <StatusBadge domain="apiCustomer" value={c.status} /> },
  ];

  const refresh = () => {
    list.reload();
    detail.reload();
  };
  const label = (c: Customer) => c.name ?? "this customer";
  const openRestrict = (c: Customer) =>
    confirm({
      title: `Restrict ${label(c)}'s account?`,
      description: "The account is marked Restricted. What a restriction blocks on the storefront is not yet specified (Q-RESTRICTION), so nothing else changes yet.",
      confirmLabel: "Restrict account",
      tone: "danger",
      reason: { label: "Reason for restriction", placeholder: "e.g. Repeated chargebacks under review", hint: "Recorded in the audit log. Avoid unnecessary personal details." },
      onConfirm: (reason) => attempt(() => customersApi.restrict(c.id, reason), `${label(c)}'s account is restricted.`, refresh),
    });
  const openLift = (c: Customer) =>
    confirm({
      title: `Lift the restriction on ${label(c)}?`,
      description: "The account returns to Active.",
      confirmLabel: "Lift restriction",
      onConfirm: () => attempt(() => customersApi.lift(c.id), `The restriction on ${label(c)} is lifted.`, refresh),
    });

  return (
    <>
      <PageHeader title="Customers" description="Search customer accounts and review account restrictions. Contact details are always masked by the API." />
      <Card>
        <Toolbar>
          <SearchField label="Search customers" placeholder="Name, customer ID or city" value={query} onChange={setQuery} />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={statusOptions("apiCustomer")} />
          <FilterSelect label="City" value={city} onChange={setCity} options={cities.map((c) => ({ value: c, label: c }))} />
          <FilterSelect label="Orders" value={orders} onChange={setOrders} options={[{ value: "with", label: "Has orders" }, { value: "none", label: "No orders yet" }]} allLabel="Any" />
          <ClearFilters active={Boolean(query || status || city || orders)} onClear={() => { setQuery(""); setStatus(""); setCity(""); setOrders(""); }} />
        </Toolbar>
        <ApiView state={list} label="Loading customers…">
          {() => <DataTable caption="Customers" rows={rows} columns={columns} getRowId={(c) => c.id} initialSort={{ key: "joined", direction: "desc" }} resetKey={`${query}|${status}|${city}|${orders}`} />}
        </ApiView>
      </Card>

      <Dialog open={Boolean(selectedId)} onOpenChange={(o) => !o && setSelectedId(null)}>
        {selectedId && (
          <SheetContent title={detail.data?.name ?? "Customer"} description={selectedId}>
            {detail.data && detail.data.id === selectedId ? (
              <CustomerDetail customer={detail.data} onRestrict={() => openRestrict(detail.data!)} onLift={() => openLift(detail.data!)} />
            ) : detail.error ? (
              <InlineAlert tone="danger" title="Couldn't load this customer">{detail.error}</InlineAlert>
            ) : (
              <LoadingState />
            )}
          </SheetContent>
        )}
      </Dialog>
      {confirmDialog}
    </>
  );
}

function CustomerDetail({ customer, onRestrict, onLift }: { customer: CustomerDetailData; onRestrict: () => void; onLift: () => void }) {
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusBadge domain="apiCustomer" value={customer.status} />
        {customer.status === "active" ? (
          <Button variant="destructive" onClick={onRestrict}>
            <Ban aria-hidden="true" />
            Restrict account
          </Button>
        ) : customer.status === "restricted" ? (
          <Button variant="outline" onClick={onLift}>
            <ShieldCheck aria-hidden="true" />
            Lift restriction
          </Button>
        ) : null}
      </div>
      {customer.restriction && (
        <InlineAlert tone="danger" title="Account restricted">
          {customer.restriction.reason}
          <span className="mt-1 block text-xs text-muted-foreground">
            By {customer.restriction.restricted_by ?? "an administrator"} · {formatDateTime(customer.restriction.restricted_at)}
          </span>
        </InlineAlert>
      )}
      <DetailList
        items={[
          { label: "Email (masked)", value: customer.email ?? "—" },
          { label: "Phone (masked)", value: customer.phone ?? "—" },
          { label: "City", value: customer.city ?? "—" },
          { label: "Joined", value: formatDate(customer.joined_at) },
          { label: "Saved addresses", value: customer.address_count },
          { label: "Orders", value: customer.order_count },
        ]}
      />
      <section>
        <SectionTitle>Recent orders</SectionTitle>
        {customer.recent_orders.length ? (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {customer.recent_orders.map((o) => (
              <li key={o.order_number} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                <Link href={`/admin/orders?order=${encodeURIComponent(o.order_number)}`} className="font-medium text-primary hover:underline">{o.order_number}</Link>
                <span className="text-xs text-muted-foreground">{formatDate(o.placed_at)}</span>
                <StatusBadge domain="apiOrder" value={o.status} />
                <span className="tabular-nums">{formatINR(o.total_paise)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No orders.</p>
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        Support tickets are on the <Link href="/admin/support" className="text-primary hover:underline">Support</Link> page.
      </p>
    </div>
  );
}
