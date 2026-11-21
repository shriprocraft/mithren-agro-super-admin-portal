"use client";

import * as React from "react";
import Link from "next/link";
import { Lock, Pencil, Plus } from "lucide-react";
import { ApiView, UnclearValue } from "@/components/admin/api-state";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Field } from "@/components/admin/field";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, InlineAlert, NeedsClarification, PageHeader, StatusBadge, Timeline } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { DateRangeFilter } from "@/components/admin/widgets";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { auditApi, commissionsApi } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { CommissionRule, Earning } from "@/lib/api/types";
import { liveRange, type DateRange } from "@/lib/dates";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { formatBp, percentToBp } from "@/lib/money";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

export function CommissionsView() {
  const { toast } = useAdmin();
  const rules = useApi(() => commissionsApi.rules(), []);
  const history = useApi(() => auditApi.list({ target_type: "commission_rule" }), []);
  const [editing, setEditing] = React.useState<CommissionRule | "new" | null>(null);
  const [query, setQuery] = React.useState("");
  const [seller, setSeller] = React.useState("");
  const [state, setState] = React.useState("");
  const [range, setRange] = React.useState<DateRange>(() => liveRange("all"));
  const records = useApi(() => commissionsApi.records({ state: state || undefined, from: range.from, to: range.to }), [state, range.from, range.to]);
  const earnings = records.data?.items ?? [];
  const sellers = [...new Map(earnings.map((e) => [e.seller.id, e.seller.name ?? e.seller.id])).entries()];
  const rows = earnings.filter((e) => (!seller || e.seller.id === seller) && matchesSearch(query, [e.order_number, e.seller.name, e.settlement_number]));

  const ruleColumns: Column<CommissionRule>[] = [
    { key: "category", header: "Seller category", sortValue: (r) => r.category, cell: (r) => <span className="font-medium">{r.category}</span> },
    { key: "rate", header: "Rate", align: "right", sortValue: (r) => r.rate_bp, cell: (r) => <span className="tabular-nums">{formatBp(r.rate_bp)} <span className="text-xs text-muted-foreground">({r.rate_bp} bp)</span></span> },
    { key: "updated", header: "Last changed", sortValue: (r) => r.updated_at, cell: (r) => formatDateTime(r.updated_at) },
    {
      key: "edit",
      header: "Edit",
      srOnlyHeader: true,
      align: "right",
      cell: (r) => (
        <Button size="sm" variant="outline" onClick={() => setEditing(r)}>
          <Pencil aria-hidden="true" />
          Change rate<span className="sr-only"> for {r.category}</span>
        </Button>
      ),
    },
  ];
  const recordColumns: Column<Earning>[] = [
    { key: "order", header: "Seller order", sortValue: (e) => e.order_number, cell: (e) => <span className="font-medium">{e.order_number}</span> },
    { key: "seller", header: "Seller", sortValue: (e) => e.seller.name, cell: (e) => <Link href={`/admin/sellers?seller=${e.seller.id}`} className="text-primary hover:underline">{e.seller.name ?? e.seller.id}</Link> },
    { key: "delivered", header: "Delivered", sortValue: (e) => e.delivered_at, cell: (e) => formatDate(e.delivered_at) },
    { key: "gross", header: "Gross", align: "right", sortValue: (e) => e.gross_paise, cell: (e) => formatINR(e.gross_paise) },
    { key: "rate", header: "Rate", align: "right", sortValue: (e) => e.commission_rate_bp, cell: (e) => formatBp(e.commission_rate_bp) },
    { key: "commission", header: "Commission", align: "right", sortValue: (e) => e.commission_paise, cell: (e) => formatINR(e.commission_paise) },
    { key: "net", header: "Net to seller", align: "right", sortValue: (e) => e.net_paise, cell: (e) => <span className="font-medium">{formatINR(e.net_paise)}</span> },
    { key: "state", header: "State", sortValue: (e) => e.state, cell: (e) => <div className="flex flex-col gap-0.5"><StatusBadge domain="apiEarning" value={e.state} />{e.settlement_number && <span className="text-xs text-muted-foreground">{e.settlement_number}</span>}</div> },
  ];

  return (
    <>
      <PageHeader
        title="Commissions"
        description="The commission rate for each seller category, and the commission the Seller app recorded on every delivered seller order."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus aria-hidden="true" />
            Add a category rate
          </Button>
        }
      />
      <InlineAlert tone="info" title="Applied by the Seller app" className="mb-5">
        The Seller app fixes an order&apos;s commission when the order is delivered, from these rates (weighted by each item&apos;s category). Changing a rate changes orders delivered after the change; recorded commissions are never re-priced.
      </InlineAlert>
      <ApiView state={rules} label="Loading commission rules…">
        {(data) => (
          <div className="grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2" title="Category rates" description="Matched to the seller's product category, ignoring capital letters.">
              <DataTable caption="Commission rates by category" rows={data.items} columns={ruleColumns} getRowId={(r) => r.id} initialSort={{ key: "category", direction: "asc" }} emptyTitle="No category rates" emptyDescription="Every category uses the default rate." />
            </Card>
            <Card title="Default rate" description="For categories without a rate of their own.">
              <UnclearValue value={data.default_rate} />
              <div className="mt-4">
                <NeedsClarification refId="Q-COMMISSION-PRECEDENCE">Seller-specific rates, flat fees and how a rate change should treat orders already in progress are not defined, so only category rates can be set.</NeedsClarification>
              </div>
            </Card>
          </div>
        )}
      </ApiView>

      <Card className="mt-6" title="Rate history" description="Every rate change, from the audit log.">
        <ApiView state={history} label="Loading history…">
          {(data) =>
            data.items.length ? (
              <Timeline
                items={data.items.slice(0, 20).map((e) => ({
                  at: formatDateTime(e.at),
                  title: (
                    <>
                      {e.summary}
                      {e.note && <span className="text-muted-foreground"> — {e.note}</span>}
                    </>
                  ),
                  meta: e.actor_name,
                }))}
              />
            ) : (
              <p className="text-sm text-muted-foreground">No rate has been changed from the portal yet.</p>
            )
          }
        </ApiView>
      </Card>

      <Card className="mt-6" title={<span className="inline-flex items-center gap-2"><Lock className="size-4 text-muted-foreground" aria-hidden="true" />Commission records</span>} description="One record per delivered seller order, as the Seller app recorded it. Read-only.">
        <Toolbar>
          <SearchField label="Search records" placeholder="Seller order, seller or settlement" value={query} onChange={setQuery} />
          <FilterSelect label="Seller" value={seller} onChange={setSeller} options={sellers.map(([value, label]) => ({ value, label }))} />
          <FilterSelect label="State" value={state} onChange={setState} options={statusOptions("apiEarning")} />
          <DateRangeFilter value={range} onChange={setRange} live label="Delivered" />
          <ClearFilters active={Boolean(query || seller || state)} onClear={() => { setQuery(""); setSeller(""); setState(""); }} />
        </Toolbar>
        <ApiView state={records} label="Loading commission records…">
          {() => <DataTable caption="Commission records" rows={rows} columns={recordColumns} getRowId={(e) => e.id} initialSort={{ key: "delivered", direction: "desc" }} resetKey={`${query}|${seller}|${state}|${range.from}|${range.to}`} minWidth={1000} emptyTitle="No commission records" emptyDescription="Records appear once seller orders are delivered." />}
        </ApiView>
      </Card>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null && (
          <RuleForm
            rule={editing === "new" ? null : editing}
            onCancel={() => setEditing(null)}
            onSave={async (category, bp, reason) => {
              try {
                const saved = await commissionsApi.setRule(category, bp, reason);
                toast.success(`${saved.category}: commission set to ${formatBp(saved.rate_bp)}.`);
                setEditing(null);
                rules.reload();
                history.reload();
                return null;
              } catch (error) {
                return errorMessage(error);
              }
            }}
          />
        )}
      </Dialog>
    </>
  );
}

function RuleForm({ rule, onSave, onCancel }: { rule: CommissionRule | null; onSave: (category: string, bp: number, reason: string) => Promise<string | null>; onCancel: () => void }) {
  const [category, setCategory] = React.useState(rule?.category ?? "");
  const [rate, setRate] = React.useState(rule ? String(rule.rate_bp / 100) : "");
  const [reason, setReason] = React.useState("");
  const [errors, setErrors] = React.useState<{ category?: string; rate?: string; reason?: string }>({});
  const [failure, setFailure] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const bp = percentToBp(rate);
    const next = {
      category: category.trim() && category.trim().length <= 60 ? undefined : "Enter the seller category (up to 60 characters).",
      rate: bp !== null && bp <= 5000 ? undefined : "Enter a percentage from 0 to 50, with up to 2 decimals.",
      reason: reason.trim() ? undefined : "Enter the reason for this rate.",
    };
    setErrors(next);
    if (next.category || next.rate || next.reason || bp === null) return;
    setSaving(true);
    setFailure(await onSave(category.trim(), bp, reason.trim()));
    setSaving(false);
  };
  return (
    <DialogContent>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <DialogHeader>
          <DialogTitle>{rule ? `Change the rate for ${rule.category}` : "Add a category rate"}</DialogTitle>
          <DialogDescription>Applies to seller orders delivered after you save. Recorded in the audit log with your reason.</DialogDescription>
        </DialogHeader>
        {failure && <InlineAlert tone="danger" title="Not saved">{failure}</InlineAlert>}
        <Field label="Seller category" required error={errors.category} hint={rule ? undefined : "The category name sellers choose for their products, e.g. Fruits."}>
          <Input value={category} onChange={(e) => setCategory(e.target.value)} maxLength={60} disabled={Boolean(rule)} />
        </Field>
        <Field label="Commission (%)" required error={errors.rate} hint="0 to 50, e.g. 8 or 7.5.">
          <Input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" placeholder="8" />
        </Field>
        <Field label="Reason" required error={errors.reason}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="e.g. Launch rate agreed with sellers" />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button type="submit" loading={saving}>Save rate</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
