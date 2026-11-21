"use client";

import * as React from "react";
import Link from "next/link";
import { ApiView, UnclearValue } from "@/components/admin/api-state";
import { DataTable, RowLink, type Column } from "@/components/admin/data-table";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, DetailList, InlineAlert, LoadingState, NeedsClarification, PageHeader, SectionTitle, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Dialog, SheetContent } from "@/components/ui/dialog";
import { settlementsApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { PayoutRequest, Settlement, Unsettled } from "@/lib/api/types";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

export function SettlementsView() {
  const { attempt, confirm, confirmDialog } = useAdmin();
  const unsettled = useApi(() => settlementsApi.unsettled(), []);
  const [query, setQuery] = React.useState("");
  const [state, setState] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const list = useApi(() => settlementsApi.list({ state: state || undefined }), [state]);
  const [requestState, setRequestState] = React.useState("requested");
  const requests = useApi(() => settlementsApi.payoutRequests({ state: requestState || undefined }), [requestState]);
  const rows = (list.data?.items ?? []).filter((s) => matchesSearch(query, [s.number, s.reference, s.seller.name]));
  const refreshAll = () => {
    unsettled.reload();
    list.reload();
    requests.reload();
  };

  const settle = (u: Unsettled) =>
    confirm({
      title: `Start a settlement for ${u.seller.name ?? "this seller"}?`,
      description: `All ${u.eligible_count} eligible earnings go into one transfer of ${formatINR(u.eligible_net_paise)} (the sum of their recorded net amounts). The seller's open payout requests are marked paid by it. Send the money from the platform's bank, then record the bank reference.`,
      confirmLabel: `Settle ${formatINR(u.eligible_net_paise)}`,
      onConfirm: () => attempt(() => settlementsApi.create(u.seller.id), (s) => `Settlement ${s.number} started for ${formatINR(s.amount_paise)}.`, refreshAll),
    });
  const markPaid = (s: Settlement) =>
    confirm({
      title: `Record settlement ${s.number} as paid?`,
      description: `Enter the bank's transaction reference (UTR) for the ${formatINR(s.amount_paise)} transfer. A settlement is never marked paid without one.`,
      confirmLabel: "Mark paid",
      reason: { label: "Bank reference (UTR)", placeholder: "e.g. HDFCN52026112112345", hint: "Up to 100 characters." },
      onConfirm: (reference) => attempt(() => settlementsApi.markPaid(s.id, reference), `Settlement ${s.number} is paid.`, refreshAll),
    });
  const decide = (r: PayoutRequest, decision: "approve" | "reject") =>
    confirm({
      title: `${decision === "approve" ? "Approve" : "Reject"} payout request ${r.number}?`,
      description:
        decision === "approve"
          ? "Approving records the decision; the money is paid by the seller's next settlement."
          : "The request is closed without a payout. Your reason is kept in the audit log (the seller doesn't see it yet).",
      confirmLabel: decision === "approve" ? "Approve request" : "Reject request",
      tone: decision === "reject" ? "danger" : "default",
      reason: decision === "reject" ? { label: "Reason", placeholder: "e.g. Bank details not verified" } : undefined,
      onConfirm: (reason) =>
        attempt(
          () => (decision === "approve" ? settlementsApi.approveRequest(r.id) : settlementsApi.rejectRequest(r.id, reason)),
          `Payout request ${r.number} ${decision === "approve" ? "approved" : "rejected"}.`,
          refreshAll,
        ),
    });

  const unsettledColumns: Column<Unsettled>[] = [
    { key: "seller", header: "Seller", sortValue: (u) => u.seller.name, cell: (u) => <Link href={`/admin/sellers?seller=${u.seller.id}`} className="font-medium text-primary hover:underline">{u.seller.name ?? u.seller.id}</Link> },
    { key: "eligible", header: "Eligible", align: "right", sortValue: (u) => u.eligible_net_paise, cell: (u) => <div><p className="font-medium tabular-nums">{formatINR(u.eligible_net_paise)}</p><p className="text-xs text-muted-foreground">{u.eligible_count} order{u.eligible_count === 1 ? "" : "s"}</p></div> },
    { key: "pending", header: "In return window", align: "right", sortValue: (u) => u.pending_net_paise, cell: (u) => <div><p className="tabular-nums">{formatINR(u.pending_net_paise)}</p><p className="text-xs text-muted-foreground">{u.pending_count} order{u.pending_count === 1 ? "" : "s"}</p></div> },
    { key: "requests", header: "Open payout requests", align: "right", sortValue: (u) => u.open_payout_requests_paise, cell: (u) => formatINR(u.open_payout_requests_paise) },
    { key: "act", header: "Settle", srOnlyHeader: true, align: "right", cell: (u) => (u.eligible_count > 0 && u.eligible_net_paise > 0 ? <Button size="sm" onClick={() => settle(u)}>Settle<span className="sr-only"> {u.seller.name}</span></Button> : <span className="text-xs text-muted-foreground">Nothing eligible</span>) },
  ];
  const columns: Column<Settlement>[] = [
    { key: "number", header: "Settlement", sortValue: (s) => s.number, cell: (s) => <RowLink onClick={() => setSelectedId(s.id)} sub={formatDate(s.initiated_at)}>{s.number}</RowLink> },
    { key: "seller", header: "Seller", sortValue: (s) => s.seller.name, cell: (s) => s.seller.name ?? s.seller.id },
    { key: "orders", header: "Orders", align: "right", sortValue: (s) => s.earnings_count, cell: (s) => s.earnings_count },
    { key: "amount", header: "Amount", align: "right", sortValue: (s) => s.amount_paise, cell: (s) => formatINR(s.amount_paise) },
    { key: "ref", header: "Bank reference", cell: (s) => (s.reference ? <code className="text-xs">{s.reference}</code> : <span className="text-xs text-muted-foreground">Not recorded</span>) },
    { key: "state", header: "State", sortValue: (s) => s.state, cell: (s) => <StatusBadge domain="apiSettlement" value={s.state} /> },
    { key: "act", header: "Actions", srOnlyHeader: true, align: "right", cell: (s) => (s.state === "processing" ? <Button size="sm" variant="outline" onClick={() => markPaid(s)}>Record payment<span className="sr-only"> {s.number}</span></Button> : null) },
  ];
  const requestColumns: Column<PayoutRequest>[] = [
    { key: "number", header: "Request", sortValue: (r) => r.number, cell: (r) => <span className="font-medium">{r.number}</span> },
    { key: "seller", header: "Seller", sortValue: (r) => r.seller.name, cell: (r) => r.seller.name ?? r.seller.id },
    { key: "amount", header: "Amount", align: "right", sortValue: (r) => r.amount_paise, cell: (r) => formatINR(r.amount_paise) },
    { key: "at", header: "Requested", sortValue: (r) => r.requested_at, cell: (r) => formatDateTime(r.requested_at) },
    { key: "state", header: "State", sortValue: (r) => r.state, cell: (r) => <div className="flex flex-col gap-0.5"><StatusBadge domain="apiPayoutRequest" value={r.state} />{r.note && <span className="text-xs text-muted-foreground">{r.note}</span>}</div> },
    {
      key: "act",
      header: "Actions",
      srOnlyHeader: true,
      align: "right",
      cell: (r) => (
        <div className="flex justify-end gap-1.5">
          {r.state === "requested" && <Button size="sm" variant="outline" onClick={() => decide(r, "approve")}>Approve</Button>}
          {(r.state === "requested" || r.state === "approved") && <Button size="sm" variant="ghost" onClick={() => decide(r, "reject")}>Reject</Button>}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Seller settlements"
        description="Transfers to sellers of their recorded earnings, the earnings not yet settled, and sellers' payout requests. The Seller app records the amounts; nothing here computes them."
      />
      <InlineAlert tone="info" title="How a settlement works" className="mb-5">
        Delivered orders become eligible after the Seller app&apos;s return window. Starting a settlement puts all of a seller&apos;s eligible earnings into one transfer; you send it from the platform&apos;s bank and then record the bank reference to mark it paid.
      </InlineAlert>
      <Tabs defaultValue="unsettled">
        <TabsList aria-label="Settlement views">
          <TabsTrigger value="unsettled">Unsettled earnings</TabsTrigger>
          <TabsTrigger value="settlements">Settlements</TabsTrigger>
          <TabsTrigger value="requests">Payout requests</TabsTrigger>
        </TabsList>
        <TabsContent value="unsettled">
          <Card title="Not yet in a settlement" description="Per seller, from the recorded earnings.">
            <ApiView state={unsettled} label="Loading unsettled earnings…">
              {(data) => <DataTable caption="Unsettled earnings by seller" rows={data} columns={unsettledColumns} getRowId={(u) => u.seller.id} initialSort={{ key: "eligible", direction: "desc" }} emptyTitle="Nothing outstanding" emptyDescription="Every recorded earning is in a settlement." />}
            </ApiView>
          </Card>
        </TabsContent>
        <TabsContent value="settlements">
          <Card title="Settlements">
            <Toolbar>
              <SearchField label="Search settlements" placeholder="Number, bank reference or seller" value={query} onChange={setQuery} />
              <FilterSelect label="State" value={state} onChange={setState} options={statusOptions("apiSettlement")} />
              <ClearFilters active={Boolean(query || state)} onClear={() => { setQuery(""); setState(""); }} />
            </Toolbar>
            <ApiView state={list} label="Loading settlements…">
              {() => <DataTable caption="Settlements" rows={rows} columns={columns} getRowId={(s) => s.id} initialSort={{ key: "number", direction: "desc" }} resetKey={`${query}|${state}`} minWidth={960} emptyTitle="No settlements yet" />}
            </ApiView>
            <div className="mt-4">
              <NeedsClarification refId="Q-SETTLEMENT-FAILURE">What a failed transfer does to its earnings (back to eligible, held or reversed) isn&apos;t defined, so a settlement can&apos;t be marked failed here yet.</NeedsClarification>
            </div>
          </Card>
        </TabsContent>
        <TabsContent value="requests">
          <Card title="Payout requests" description="Sellers asking to be paid their eligible balance early.">
            <Toolbar>
              <FilterSelect label="State" value={requestState} onChange={setRequestState} options={statusOptions("apiPayoutRequest")} />
            </Toolbar>
            <ApiView state={requests} label="Loading payout requests…">
              {(data) => <DataTable caption="Payout requests" rows={data.items} columns={requestColumns} getRowId={(r) => r.id} initialSort={{ key: "at", direction: "desc" }} resetKey={requestState} emptyTitle="No payout requests" />}
            </ApiView>
          </Card>
        </TabsContent>
      </Tabs>
      <SettlementDrawer settlementId={selectedId} onClose={() => setSelectedId(null)} onPaid={markPaid} />
      {confirmDialog}
    </>
  );
}

function SettlementDrawer({ settlementId, onClose, onPaid }: { settlementId: string | null; onClose: () => void; onPaid: (s: Settlement) => void }) {
  const detail = useApi(() => (settlementId ? settlementsApi.get(settlementId) : Promise.resolve(null)), [settlementId]);
  const s = detail.data && detail.data.id === settlementId ? detail.data : null;
  return (
    <Dialog open={Boolean(settlementId)} onOpenChange={(o) => !o && onClose()}>
      {settlementId && (
        <SheetContent title={s?.number ?? "Settlement"} description={s?.seller.name ?? undefined}>
          {s ? (
            <div className="grid gap-5">
              <StatusBadge domain="apiSettlement" value={s.state} />
              {s.failure_reason && <InlineAlert tone="danger" title="Transfer failed">{s.failure_reason}</InlineAlert>}
              <DetailList
                items={[
                  { label: "Amount", value: <span className="font-semibold">{formatINR(s.amount_paise)}</span> },
                  { label: "Period", value: `${formatDate(s.period_start)} – ${formatDate(s.period_end)}` },
                  { label: "Method", value: s.method },
                  { label: "Started", value: formatDateTime(s.initiated_at) },
                  { label: "Bank reference", value: s.reference ?? "Not recorded" },
                  { label: "Paid", value: s.paid_at ? formatDateTime(s.paid_at) : "Not yet" },
                ]}
              />
              <section>
                <SectionTitle>Earnings paid ({s.earnings.length})</SectionTitle>
                <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                  {s.earnings.map((e) => (
                    <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
                      <span className="font-medium">{e.order_number}</span>
                      <span className="text-xs text-muted-foreground">delivered {formatDate(e.delivered_at)} · commission {formatINR(e.commission_paise)}</span>
                      <span className="tabular-nums">{formatINR(e.net_paise)}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <UnclearValue value={s.failure_handling} />
              {s.state === "processing" && <Button className="justify-self-start" onClick={() => onPaid(s)}>Record payment</Button>}
            </div>
          ) : detail.error ? (
            <InlineAlert tone="danger" title="Couldn't load this settlement">{detail.error}</InlineAlert>
          ) : (
            <LoadingState />
          )}
        </SheetContent>
      )}
    </Dialog>
  );
}
