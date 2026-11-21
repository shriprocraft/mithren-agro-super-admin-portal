"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { ApiView } from "@/components/admin/api-state";
import { DataTable, RowLink, type Column } from "@/components/admin/data-table";
import { Field } from "@/components/admin/field";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, DetailList, InlineAlert, NeedsClarification, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, SheetContent } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { refundsApi } from "@/lib/api/admin";
import { ApiError, errorMessage } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { Refund } from "@/lib/api/types";
import { formatDateTime, formatINR } from "@/lib/format";
import { rupeesToPaise } from "@/lib/money";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

export function RefundsView() {
  const { attempt, confirm, confirmDialog, toast } = useAdmin();
  const params = useSearchParams();
  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState(params.get("status") ?? "");
  const [recon, setRecon] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(params.get("refund"));
  const [creating, setCreating] = React.useState(false);
  const list = useApi(() => refundsApi.list({ status: status || undefined, reconciliation: recon || undefined }), [status, recon]);
  const refunds = list.data?.items ?? [];
  const selected = refunds.find((r) => r.id === selectedId);
  const rows = refunds.filter((r) => matchesSearch(query, [r.id, r.order_number, r.seller_order_number, r.reference, r.reason]));

  const process = (r: Refund) =>
    confirm({
      title: `Record the transfer for this ${formatINR(r.amount_paise)} refund?`,
      description: "Refunds are paid outside the platform (bank or UPI transfer). Enter that transfer's reference to mark the refund processed. The order's payment status is not changed (Q-REFUND-STATE).",
      confirmLabel: "Mark processed",
      reason: { label: "Transfer reference", placeholder: "e.g. UPI reference or bank UTR", hint: "Up to 100 characters. Shown on the refund and in the audit log." },
      details: (
        <DetailList
          items={[
            { label: "Order", value: r.order_number },
            { label: "Seller order", value: r.seller_order_number ?? "Whole order" },
            { label: "Reason", value: r.reason },
          ]}
        />
      ),
      onConfirm: (reference) => attempt(() => refundsApi.process(r.id, reference), "The refund is marked processed.", list.reload),
    });
  const reconcile = (r: Refund) =>
    confirm({
      title: "Mark this refund as reconciled?",
      description: `Records that the transfer ${r.reference ?? ""} for ${formatINR(r.amount_paise)} was found in the bank statement.`,
      confirmLabel: "Mark reconciled",
      onConfirm: () => attempt(() => refundsApi.reconcile(r.id), "The refund is reconciled.", list.reload),
    });

  const columns: Column<Refund>[] = [
    { key: "amount", header: "Refund", sortValue: (r) => r.amount_paise, cell: (r) => <RowLink onClick={() => setSelectedId(r.id)} sub={r.reference ?? "No transfer reference yet"}>{formatINR(r.amount_paise)}</RowLink> },
    {
      key: "order",
      header: "Order",
      sortValue: (r) => r.order_number,
      cell: (r) => (
        <div>
          <Link href={`/admin/orders?order=${encodeURIComponent(r.order_number)}`} className="text-primary hover:underline">{r.order_number}</Link>
          <p className="text-xs text-muted-foreground">{r.seller_order_number ?? "Whole order"}</p>
        </div>
      ),
    },
    { key: "reason", header: "Reason", cell: (r) => <span className="line-clamp-2 max-w-[14rem]">{r.reason}</span> },
    { key: "requested", header: "Recorded", sortValue: (r) => r.requested_at, cell: (r) => <span className="whitespace-nowrap">{formatDateTime(r.requested_at)}</span> },
    { key: "status", header: "Status", sortValue: (r) => r.status, cell: (r) => <StatusBadge domain="apiRefund" value={r.status} /> },
    { key: "recon", header: "Reconciliation", sortValue: (r) => r.reconciliation, cell: (r) => <StatusBadge domain="reconciliation" value={r.reconciliation} /> },
    {
      key: "act",
      header: "Actions",
      srOnlyHeader: true,
      align: "right",
      cell: (r) =>
        r.status === "requested" ? (
          <Button size="sm" onClick={() => process(r)}>Record transfer</Button>
        ) : r.reconciliation === "pending" ? (
          <Button size="sm" variant="outline" onClick={() => reconcile(r)}>Reconcile</Button>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="Refunds"
        description="Refunds recorded against paid orders. The money is sent outside the platform; here you record it, add the transfer reference once it is sent, then reconcile it against the statement."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            Record a refund
          </Button>
        }
      />
      <Card>
        <Toolbar>
          <SearchField label="Search refunds" placeholder="Order, seller order, reference or reason" value={query} onChange={setQuery} />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={statusOptions("apiRefund")} />
          <FilterSelect label="Reconciliation" value={recon} onChange={setRecon} options={[{ value: "pending", label: "Pending" }, { value: "matched", label: "Reconciled" }]} />
          <ClearFilters active={Boolean(query || status || recon)} onClear={() => { setQuery(""); setStatus(""); setRecon(""); }} />
        </Toolbar>
        <ApiView state={list} label="Loading refunds…">
          {() => <DataTable caption="Refunds" rows={rows} columns={columns} getRowId={(r) => r.id} initialSort={{ key: "requested", direction: "desc" }} resetKey={`${query}|${status}|${recon}`} minWidth={980} emptyTitle="No refunds" />}
        </ApiView>
      </Card>
      <div className="mt-6">
        <NeedsClarification refId="Q-REFUND-RULES">Refund eligibility, approval of customer requests and timelines are not specified. The API only checks that the order is paid and that its refunds together never exceed the order total.</NeedsClarification>
      </div>
      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelectedId(null)}>
        {selected && (
          <SheetContent title={`Refund of ${formatINR(selected.amount_paise)}`} description={`For order ${selected.order_number}`}>
            <div className="grid gap-5">
              <div className="flex flex-wrap gap-2">
                <StatusBadge domain="apiRefund" value={selected.status} />
                <StatusBadge domain="reconciliation" value={selected.reconciliation} />
              </div>
              <DetailList
                items={[
                  { label: "Order", value: <Link href={`/admin/orders?order=${encodeURIComponent(selected.order_number)}`} className="text-primary hover:underline">{selected.order_number}</Link> },
                  { label: "Seller order", value: selected.seller_order_number ?? "Whole order" },
                  { label: "Amount", value: formatINR(selected.amount_paise) },
                  { label: "Reason", value: selected.reason },
                  { label: "Recorded", value: `${formatDateTime(selected.requested_at)}${selected.requested_by ? ` by ${selected.requested_by}` : ""}` },
                  { label: "Processed", value: selected.processed_at ? `${formatDateTime(selected.processed_at)}${selected.processed_by ? ` by ${selected.processed_by}` : ""}` : "Not yet" },
                  { label: "Transfer reference", value: selected.reference ?? "—" },
                  { label: "Reconciled", value: selected.reconciled_at ? formatDateTime(selected.reconciled_at) : "Not yet" },
                ]}
              />
              <div className="flex flex-wrap gap-2">
                {selected.status === "requested" && <Button onClick={() => process(selected)}>Record transfer</Button>}
                {selected.status === "processed" && selected.reconciliation === "pending" && <Button variant="outline" onClick={() => reconcile(selected)}>Mark reconciled</Button>}
              </div>
            </div>
          </SheetContent>
        )}
      </Dialog>
      <Dialog open={creating} onOpenChange={setCreating}>
        {creating && (
          <RefundForm
            initialOrder={params.get("order") ?? ""}
            onCancel={() => setCreating(false)}
            onSave={async (body) => {
              try {
                await refundsApi.create(body);
                toast.success(`Refund of ${formatINR(body.amount_paise)} recorded for ${body.order_number}.`);
                setCreating(false);
                list.reload();
                return null;
              } catch (error) {
                if (error instanceof ApiError && typeof error.details.available_paise === "number") {
                  return `${error.message} At most ${formatINR(error.details.available_paise)} can still be refunded on this order.`;
                }
                return errorMessage(error);
              }
            }}
          />
        )}
      </Dialog>
      {confirmDialog}
    </>
  );
}

function RefundForm({ initialOrder, onSave, onCancel }: { initialOrder: string; onSave: (body: { order_number: string; seller_order_number: string | null; amount_paise: number; reason: string }) => Promise<string | null>; onCancel: () => void }) {
  const [order, setOrder] = React.useState(initialOrder);
  const [sellerOrder, setSellerOrder] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [errors, setErrors] = React.useState<{ order?: string; amount?: string; reason?: string }>({});
  const [failure, setFailure] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const paise = rupeesToPaise(amount);
    const next = {
      order: order.trim() ? undefined : "Enter the order number.",
      amount: paise && paise > 0 ? undefined : "Enter an amount in rupees, e.g. 120 or 120.50.",
      reason: reason.trim() ? undefined : "Enter the reason for the refund.",
    };
    setErrors(next);
    if (next.order || next.amount || next.reason || !paise) return;
    setSaving(true);
    setFailure(await onSave({ order_number: order.trim().toUpperCase(), seller_order_number: sellerOrder.trim().toUpperCase() || null, amount_paise: paise, reason: reason.trim() }));
    setSaving(false);
  };
  return (
    <DialogContent>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <DialogHeader>
          <DialogTitle>Record a refund</DialogTitle>
          <DialogDescription>Only for an order whose payment is Paid. Send the money outside the platform, then record the transfer reference on the refund.</DialogDescription>
        </DialogHeader>
        {failure && <InlineAlert tone="danger" title="Not recorded">{failure}</InlineAlert>}
        <Field label="Order number" required error={errors.order}>
          <Input value={order} onChange={(e) => setOrder(e.target.value)} maxLength={40} placeholder="e.g. MA-000123" />
        </Field>
        <Field label="Seller order number" hint="Optional: the seller's part of the order this refund is for.">
          <Input value={sellerOrder} onChange={(e) => setSellerOrder(e.target.value)} maxLength={40} placeholder="e.g. SO-000045" />
        </Field>
        <Field label="Amount (₹)" required error={errors.amount}>
          <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" />
        </Field>
        <Field label="Reason" required error={errors.reason} hint="Recorded on the refund and in the audit log.">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button type="submit" loading={saving}>Record refund</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
