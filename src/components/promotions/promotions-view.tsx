"use client";

import * as React from "react";
import { Pencil, Plus, Star, X } from "lucide-react";
import { ApiImage } from "@/components/admin/api-image";
import { ApiView, RecordedOnlyNotice } from "@/components/admin/api-state";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Field } from "@/components/admin/field";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, EmptyState, InlineAlert, NeedsClarification, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { Button } from "@/components/ui/button";
import { Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { productsApi, promotionsApi, type PromotionKind } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { Banner, BannerInput, Campaign, CampaignInput, Coupon, CouponInput, Product } from "@/lib/api/types";
import { istDay, liveScheduleState } from "@/lib/dates";
import { formatDate, formatINR, humanize } from "@/lib/format";
import { paiseToRupeesInput, rupeesToPaise } from "@/lib/money";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

type Editing = { kind: "coupons"; item: Coupon | null } | { kind: "campaigns"; item: Campaign | null } | { kind: "banners"; item: Banner | null } | null;

/** An IST calendar day as the start or end of that day, for the API's timestamps. */
const dayStart = (day: string) => `${day}T00:00:00+05:30`;
const dayEnd = (day: string) => `${day}T23:59:59+05:30`;
const discountLabel = (c: Coupon) => (c.discount_type === "percentage" ? `${c.discount_value}% off` : `${formatINR(c.discount_value)} off`);
const Dates = ({ from, to }: { from: string; to: string }) => (
  <span className="whitespace-nowrap">
    {formatDate(istDay(from))} – {formatDate(istDay(to))}
  </span>
);

/** The fields of `next` that differ from `original` (dates compared as instants). */
function changed<T extends Record<string, unknown>>(original: Record<string, unknown>, next: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(next) as (keyof T)[]) {
    const a = original[key as string];
    const b = next[key];
    const same = typeof a === "string" && typeof b === "string" && /T\d\d:/.test(a) && /T\d\d:/.test(b) ? Date.parse(a) === Date.parse(b) : JSON.stringify(a) === JSON.stringify(b);
    if (!same) out[key] = b;
  }
  return out;
}

export function PromotionsView() {
  const { attempt, act, confirm, confirmDialog, toast } = useAdmin();
  const coupons = useApi(() => promotionsApi.coupons(), []);
  const campaigns = useApi(() => promotionsApi.campaigns(), []);
  const banners = useApi(() => promotionsApi.banners(), []);
  const featured = useApi(() => promotionsApi.featured(), []);
  const products = useApi(() => productsApi.list({ approval: "approved" }), []);
  const [editing, setEditing] = React.useState<Editing>(null);
  const [query, setQuery] = React.useState("");
  const [schedule, setSchedule] = React.useState("");
  const [enabled, setEnabled] = React.useState("");
  const productName = React.useCallback((id: string) => products.data?.items.find((p) => p.id === id)?.title ?? id, [products.data]);
  const reloadKind = (kind: PromotionKind) => (kind === "coupons" ? coupons.reload() : kind === "campaigns" ? campaigns.reload() : banners.reload());

  const toggle = (kind: PromotionKind, id: string, label: string, on: boolean) => {
    if (on) return act(() => promotionsApi.setEnabled(kind, id, true), `${label} enabled.`, () => reloadKind(kind));
    confirm({
      title: `Disable ${label}?`,
      description: "It is marked Disabled. Checkout and the storefront don't use promotions yet, so nothing changes for customers.",
      confirmLabel: "Disable",
      tone: "danger",
      onConfirm: () => attempt(() => promotionsApi.setEnabled(kind, id, false), `${label} disabled.`, () => reloadKind(kind)),
    });
  };
  const saved = (kind: PromotionKind, message: string) => {
    toast.success(message);
    setEditing(null);
    reloadKind(kind);
    return null;
  };
  const filterSchedule = (item: { starts_at: string; ends_at: string; enabled: boolean }) =>
    (!schedule || liveScheduleState(item.starts_at, item.ends_at) === schedule) && (!enabled || String(item.enabled) === enabled);

  const couponRows = (coupons.data?.items ?? []).filter((c) => filterSchedule(c) && matchesSearch(query, [c.code, c.description]));
  const campaignRows = (campaigns.data?.items ?? []).filter((c) => filterSchedule(c) && matchesSearch(query, [c.name, c.description]));

  const couponColumns: Column<Coupon>[] = [
    { key: "code", header: "Code", sortValue: (c) => c.code, cell: (c) => <div><code className="rounded bg-secondary px-1.5 py-0.5 text-[13px] font-semibold text-secondary-foreground">{c.code}</code><p className="mt-1 line-clamp-1 max-w-[16rem] text-xs text-muted-foreground">{c.description}</p></div> },
    { key: "discount", header: "Discount", sortValue: (c) => c.discount_value, cell: discountLabel },
    { key: "dates", header: "Valid", sortValue: (c) => c.starts_at, cell: (c) => <Dates from={c.starts_at} to={c.ends_at} /> },
    { key: "usage", header: "Used / limit", align: "right", cell: (c) => `${c.used_count} / ${c.usage_limit ?? "no limit"}` },
    { key: "schedule", header: "Schedule", cell: (c) => <StatusBadge domain="schedule" value={liveScheduleState(c.starts_at, c.ends_at)} /> },
    { key: "enabled", header: "Enabled", cell: (c) => <Switch checked={c.enabled} onCheckedChange={(v) => toggle("coupons", c.id, c.code, v)} aria-label={`${c.code} enabled`} /> },
    { key: "edit", header: "Edit", srOnlyHeader: true, align: "right", cell: (c) => <Button size="icon-sm" variant="ghost" onClick={() => setEditing({ kind: "coupons", item: c })} aria-label={`Edit ${c.code}`}><Pencil /></Button> },
  ];
  const campaignColumns: Column<Campaign>[] = [
    { key: "name", header: "Campaign", sortValue: (c) => c.name, cell: (c) => <div><p className="font-medium">{c.name}</p><p className="line-clamp-1 max-w-[16rem] text-xs text-muted-foreground">{c.description}</p></div> },
    { key: "kind", header: "Type", sortValue: (c) => c.kind, cell: (c) => humanize(c.kind) },
    { key: "dates", header: "Runs", sortValue: (c) => c.starts_at, cell: (c) => <Dates from={c.starts_at} to={c.ends_at} /> },
    { key: "products", header: "Products", cell: (c) => <span className="line-clamp-2 max-w-[14rem] text-xs">{c.product_ids.map(productName).join(", ") || "—"}</span> },
    { key: "schedule", header: "Schedule", cell: (c) => <StatusBadge domain="schedule" value={liveScheduleState(c.starts_at, c.ends_at)} /> },
    { key: "enabled", header: "Enabled", cell: (c) => <Switch checked={c.enabled} onCheckedChange={(v) => toggle("campaigns", c.id, c.name, v)} aria-label={`${c.name} enabled`} /> },
    { key: "edit", header: "Edit", srOnlyHeader: true, align: "right", cell: (c) => <Button size="icon-sm" variant="ghost" onClick={() => setEditing({ kind: "campaigns", item: c })} aria-label={`Edit ${c.name}`}><Pencil /></Button> },
  ];
  const filters = (
    <>
      <FilterSelect label="Schedule" value={schedule} onChange={setSchedule} options={statusOptions("schedule")} />
      <FilterSelect label="Enabled" value={enabled} onChange={setEnabled} options={statusOptions("enabled")} allLabel="Any" />
      <ClearFilters active={Boolean(query || schedule || enabled)} onClear={() => { setQuery(""); setSchedule(""); setEnabled(""); }} />
    </>
  );

  return (
    <>
      <PageHeader title="Promotions" description="Coupons, discount and seasonal campaigns, featured products and banners with their dates and limits." />
      <RecordedOnlyNotice>Promotions are stored but not applied yet: checkout gives no coupon or campaign discount and the storefront shows no banner or featured list until those rules are agreed (Q-COUPON-RULES). New promotions start disabled unless you switch them on.</RecordedOnlyNotice>
      <Tabs defaultValue="coupons">
        <TabsList aria-label="Promotion types">
          <TabsTrigger value="coupons">Coupons ({coupons.data?.items.length ?? "…"})</TabsTrigger>
          <TabsTrigger value="campaigns">Campaigns ({campaigns.data?.items.length ?? "…"})</TabsTrigger>
          <TabsTrigger value="featured">Featured products ({featured.data?.items.length ?? "…"})</TabsTrigger>
          <TabsTrigger value="banners">Banners ({banners.data?.items.length ?? "…"})</TabsTrigger>
        </TabsList>
        <TabsContent value="coupons">
          <Card title="Coupons" actions={<Button onClick={() => setEditing({ kind: "coupons", item: null })}><Plus aria-hidden="true" />New coupon</Button>}>
            <Toolbar>
              <SearchField label="Search coupons" placeholder="Code or description" value={query} onChange={setQuery} />
              {filters}
            </Toolbar>
            <ApiView state={coupons} label="Loading coupons…">
              {() => <DataTable caption="Coupons" rows={couponRows} columns={couponColumns} getRowId={(c) => c.id} initialSort={{ key: "dates", direction: "desc" }} resetKey={`${query}|${schedule}|${enabled}`} minWidth={900} emptyTitle="No coupons" />}
            </ApiView>
          </Card>
          <div className="mt-4">
            <NeedsClarification refId="Q-COUPON-RULES">Per-customer limits, minimum order value, stacking with campaigns, eligible products and who funds the discount are not specified.</NeedsClarification>
          </div>
        </TabsContent>
        <TabsContent value="campaigns">
          <Card title="Discount and seasonal campaigns" actions={<Button onClick={() => setEditing({ kind: "campaigns", item: null })}><Plus aria-hidden="true" />New campaign</Button>}>
            <Toolbar>
              <SearchField label="Search campaigns" placeholder="Name or description" value={query} onChange={setQuery} />
              {filters}
            </Toolbar>
            <ApiView state={campaigns} label="Loading campaigns…">
              {() => <DataTable caption="Campaigns" rows={campaignRows} columns={campaignColumns} getRowId={(c) => c.id} initialSort={{ key: "dates", direction: "desc" }} resetKey={`${query}|${schedule}|${enabled}`} minWidth={940} emptyTitle="No campaigns" />}
            </ApiView>
          </Card>
        </TabsContent>
        <TabsContent value="featured">
          <FeaturedTab
            featured={featured.data?.items ?? []}
            loading={featured.data === undefined}
            products={products.data?.items ?? []}
            onAdd={(id) => act(() => promotionsApi.feature(id), "Product featured.", featured.reload)}
            onRemove={(id, name) =>
              confirm({
                title: `Remove ${name} from featured?`,
                description: "It is no longer marked as featured.",
                confirmLabel: "Remove",
                tone: "danger",
                onConfirm: () => attempt(() => promotionsApi.unfeature(id), `${name} removed from featured.`, featured.reload),
              })
            }
          />
        </TabsContent>
        <TabsContent value="banners">
          <Card title="Banners" actions={<Button onClick={() => setEditing({ kind: "banners", item: null })}><Plus aria-hidden="true" />New banner</Button>}>
            <ApiView state={banners} label="Loading banners…">
              {(data) =>
                data.items.length ? (
                  <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {data.items.map((b) => (
                      <li key={b.id} className="overflow-hidden rounded-2xl border border-border">
                        <ApiImage src={b.image_src} alt={b.image_alt} className="aspect-[2/1] w-full" />
                        <div className="grid gap-2 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium">{b.title}</p>
                            <StatusBadge domain="schedule" value={liveScheduleState(b.starts_at, b.ends_at)} />
                          </div>
                          <p className="text-xs text-muted-foreground"><Dates from={b.starts_at} to={b.ends_at} />{b.link_href ? ` · links to ${b.link_href}` : ""}</p>
                          <div className="flex items-center justify-between">
                            <label className="flex items-center gap-2 text-sm">
                              <Switch checked={b.enabled} onCheckedChange={(v) => toggle("banners", b.id, b.title, v)} aria-label={`${b.title} enabled`} />
                              {b.enabled ? "Enabled" : "Disabled"}
                            </label>
                            <Button size="sm" variant="ghost" onClick={() => setEditing({ kind: "banners", item: b })}>
                              <Pencil aria-hidden="true" />
                              Edit<span className="sr-only"> {b.title}</span>
                            </Button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState title="No banners" description="Add a banner with an image URL, alt text and dates." />
                )
              }
            </ApiView>
            <p className="mt-3 text-xs text-muted-foreground">Image upload isn&apos;t available here yet: use an image URL (starting with / or https://).</p>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing?.kind === "coupons" && (
          <CouponForm
            key={editing.item?.id ?? "new"}
            coupon={editing.item}
            onCancel={() => setEditing(null)}
            onSave={async (input) => {
              try {
                if (editing.item) {
                  const { enabled: _enabled, ...rest } = input;
                  void _enabled;
                  await promotionsApi.updateCoupon(editing.item.id, changed(editing.item as unknown as Record<string, unknown>, rest));
                } else await promotionsApi.createCoupon(input);
                return saved("coupons", `Coupon ${input.code.toUpperCase()} saved.`);
              } catch (error) {
                return errorMessage(error);
              }
            }}
          />
        )}
        {editing?.kind === "campaigns" && (
          <CampaignForm
            key={editing.item?.id ?? "new"}
            campaign={editing.item}
            products={products.data?.items ?? []}
            onCancel={() => setEditing(null)}
            onSave={async (input) => {
              try {
                if (editing.item) {
                  const { enabled: _enabled, ...rest } = input;
                  void _enabled;
                  await promotionsApi.updateCampaign(editing.item.id, changed(editing.item as unknown as Record<string, unknown>, rest));
                } else await promotionsApi.createCampaign(input);
                return saved("campaigns", `Campaign ${input.name} saved.`);
              } catch (error) {
                return errorMessage(error);
              }
            }}
          />
        )}
        {editing?.kind === "banners" && (
          <BannerForm
            key={editing.item?.id ?? "new"}
            banner={editing.item}
            onCancel={() => setEditing(null)}
            onSave={async (input) => {
              try {
                if (editing.item) {
                  const { enabled: _enabled, ...rest } = input;
                  void _enabled;
                  await promotionsApi.updateBanner(editing.item.id, changed(editing.item as unknown as Record<string, unknown>, rest));
                } else await promotionsApi.createBanner(input);
                return saved("banners", `Banner ${input.title} saved.`);
              } catch (error) {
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

function FeaturedTab({ featured, loading, products, onAdd, onRemove }: { featured: { product_id: string; name: string; seller: { name: string | null }; added_at: string; listed: boolean }[]; loading: boolean; products: Product[]; onAdd: (id: string) => Promise<unknown>; onRemove: (id: string, name: string) => void }) {
  const [adding, setAdding] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const eligible = products.filter((p) => p.approval_status === "approved" && p.listing_status === "listed" && !featured.some((f) => f.product_id === p.id));
  return (
    <Card title="Featured products" description="Only approved, listed products can be featured.">
      <form
        className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!adding || pending) return;
          setPending(true);
          await onAdd(adding);
          setPending(false);
          setAdding("");
        }}
      >
        <Field label="Add an approved, listed product" className="sm:w-80">
          <NativeSelect value={adding} onChange={(e) => setAdding(e.target.value)}>
            <option value="">Choose a product…</option>
            {eligible.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} — {p.seller.shop_name ?? ""}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Button type="submit" disabled={!adding} loading={pending}>
          <Star aria-hidden="true" />
          Feature product
        </Button>
      </form>
      {featured.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {featured.map((f) => {
            const p = products.find((x) => x.id === f.product_id);
            return (
              <li key={f.product_id} className="flex items-center gap-3 rounded-2xl border border-border p-3">
                <ApiImage src={p?.image} alt="" className="size-16 shrink-0 rounded-xl border border-border" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{f.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{f.seller.name ?? ""} · since {formatDate(f.added_at)}</p>
                  {!f.listed && <p className="text-xs text-warning">No longer approved and listed</p>}
                </div>
                <Button size="icon-sm" variant="ghost" aria-label={`Remove ${f.name} from featured`} onClick={() => onRemove(f.product_id, f.name)}>
                  <X />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : loading ? null : (
        <EmptyState icon={Star} title="No featured products" description="Add an approved, listed product above." />
      )}
      <p className="mt-3 text-xs text-muted-foreground">Display order and maximum count are not specified (Q-FEATURED).</p>
    </Card>
  );
}

function FormShell({ title, onSubmit, onCancel, submitLabel, error, saving, children }: { title: string; onSubmit: (e: React.FormEvent) => void; onCancel: () => void; submitLabel: string; error: string | null; saving: boolean; children: React.ReactNode }) {
  return (
    <DialogContent className="max-w-xl">
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Saved to the marketplace. Not applied at checkout or shown on the storefront yet.</DialogDescription>
        </DialogHeader>
        {error && <InlineAlert tone="danger" title="Not saved">{error}</InlineAlert>}
        {children}
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button type="submit" loading={saving}>{submitLabel}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function useDates(startsAt?: string, endsAt?: string) {
  const [from, setFrom] = React.useState(startsAt ? istDay(startsAt) : "");
  const [to, setTo] = React.useState(endsAt ? istDay(endsAt) : "");
  const error = !from || !to ? "Choose start and end dates." : to < from ? "The end date must be on or after the start date." : undefined;
  return { from, to, setFrom, setTo, error };
}

function useSubmit<T>(onSave: (input: T) => Promise<string | null>) {
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const run = async (input: T) => {
    if (saving) return;
    setSaving(true);
    setError(await onSave(input));
    setSaving(false);
  };
  return { error, saving, run };
}

function DateFields({ dates, error }: { dates: ReturnType<typeof useDates>; error?: string }) {
  return (
    <>
      <Field label="Starts" required error={error} hint="IST day">
        <Input type="date" value={dates.from} onChange={(e) => dates.setFrom(e.target.value)} />
      </Field>
      <Field label="Ends" required hint="Through the end of this day">
        <Input type="date" value={dates.to} min={dates.from || undefined} onChange={(e) => dates.setTo(e.target.value)} />
      </Field>
    </>
  );
}

function CouponForm({ coupon, onSave, onCancel }: { coupon: Coupon | null; onSave: (input: CouponInput) => Promise<string | null>; onCancel: () => void }) {
  const [code, setCode] = React.useState(coupon?.code ?? "");
  const [description, setDescription] = React.useState(coupon?.description ?? "");
  const [type, setType] = React.useState<Coupon["discount_type"]>(coupon?.discount_type ?? "percentage");
  const [value, setValue] = React.useState(coupon ? (coupon.discount_type === "flat" ? paiseToRupeesInput(coupon.discount_value) : String(coupon.discount_value)) : "");
  const [limit, setLimit] = React.useState(coupon?.usage_limit ? String(coupon.usage_limit) : "");
  const dates = useDates(coupon?.starts_at, coupon?.ends_at);
  const [errors, setErrors] = React.useState<Record<string, string | undefined>>({});
  const submit = useSubmit(onSave);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = type === "flat" ? rupeesToPaise(value) : /^\d{1,3}$/.test(value.trim()) ? Number(value) : null;
    const next = {
      code: /^[A-Za-z0-9][A-Za-z0-9_-]{2,29}$/.test(code.trim()) ? undefined : "Use 3–30 letters, digits, - or _.",
      value: !amount || amount <= 0 ? (type === "flat" ? "Enter an amount in rupees greater than zero." : "Enter a whole percentage from 1 to 100.") : type === "percentage" && amount > 100 ? "A percentage can be at most 100." : undefined,
      limit: limit.trim() && !/^[1-9]\d{0,6}$/.test(limit.trim()) ? "Enter a whole number of at least 1, or leave empty for no limit." : undefined,
      dates: dates.error,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean) || !amount) return;
    submit.run({
      code: code.trim().toUpperCase(),
      description: description.trim(),
      discount_type: type,
      discount_value: amount,
      starts_at: dayStart(dates.from),
      ends_at: dayEnd(dates.to),
      usage_limit: limit.trim() ? Number(limit) : null,
      enabled: coupon?.enabled ?? false,
    });
  };

  return (
    <FormShell title={coupon ? `Edit ${coupon.code}` : "New coupon"} onSubmit={onSubmit} onCancel={onCancel} submitLabel={coupon ? "Save coupon" : "Create coupon"} error={submit.error} saving={submit.saving}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" required error={errors.code}>
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={30} placeholder="e.g. FRESH50" autoCapitalize="characters" />
        </Field>
        <Field label="Usage limit" error={errors.limit} hint="Optional.">
          <Input inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="Empty = no limit" />
        </Field>
        <Field label="Discount type" required>
          <NativeSelect value={type} onChange={(e) => setType(e.target.value as Coupon["discount_type"])}>
            <option value="percentage">Percentage</option>
            <option value="flat">Flat amount (₹)</option>
          </NativeSelect>
        </Field>
        <Field label={type === "percentage" ? "Discount (%)" : "Discount (₹)"} required error={errors.value}>
          <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={type === "percentage" ? "1–100, e.g. 10" : "e.g. 50"} />
        </Field>
        <DateFields dates={dates} error={errors.dates} />
      </div>
      <Field label="Description" hint="Optional, internal.">
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} className="min-h-16" />
      </Field>
    </FormShell>
  );
}

function CampaignForm({ campaign, products, onSave, onCancel }: { campaign: Campaign | null; products: Product[]; onSave: (input: CampaignInput) => Promise<string | null>; onCancel: () => void }) {
  const [name, setName] = React.useState(campaign?.name ?? "");
  const [kind, setKind] = React.useState<Campaign["kind"]>(campaign?.kind ?? "seasonal");
  const [description, setDescription] = React.useState(campaign?.description ?? "");
  const [productIds, setProductIds] = React.useState<string[]>(campaign?.product_ids ?? []);
  const dates = useDates(campaign?.starts_at, campaign?.ends_at);
  const [errors, setErrors] = React.useState<Record<string, string | undefined>>({});
  const submit = useSubmit(onSave);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = { name: name.trim() ? undefined : "Campaign name is required.", dates: dates.error };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    submit.run({ name: name.trim(), kind, description: description.trim(), starts_at: dayStart(dates.from), ends_at: dayEnd(dates.to), product_ids: productIds, enabled: campaign?.enabled ?? false });
  };

  return (
    <FormShell title={campaign ? `Edit ${campaign.name}` : "New campaign"} onSubmit={onSubmit} onCancel={onCancel} submitLabel={campaign ? "Save campaign" : "Create campaign"} error={submit.error} saving={submit.saving}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required error={errors.name} className="sm:col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="e.g. Winter Fruit Festival" />
        </Field>
        <Field label="Type" required>
          <NativeSelect value={kind} onChange={(e) => setKind(e.target.value as Campaign["kind"])}>
            <option value="seasonal">Seasonal</option>
            <option value="discount">Discount</option>
          </NativeSelect>
        </Field>
        <div className="hidden sm:block" />
        <DateFields dates={dates} error={errors.dates} />
      </div>
      <Field label="Description" hint="Optional.">
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} className="min-h-16" />
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Products (approved only)</legend>
        <div className="scrollbar-subtle grid max-h-40 gap-1 overflow-y-auto rounded-xl border border-border p-2 sm:grid-cols-2">
          {products.length ? (
            products.map((p) => (
              <label key={p.id} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-soft">
                <input type="checkbox" className="size-4 accent-primary" checked={productIds.includes(p.id)} onChange={(e) => setProductIds((ids) => (e.target.checked ? [...ids, p.id] : ids.filter((i) => i !== p.id)))} />
                {p.title}
              </label>
            ))
          ) : (
            <p className="px-2 py-1 text-sm text-muted-foreground">No approved products yet.</p>
          )}
        </div>
      </fieldset>
    </FormShell>
  );
}

function BannerForm({ banner, onSave, onCancel }: { banner: Banner | null; onSave: (input: BannerInput) => Promise<string | null>; onCancel: () => void }) {
  const [title, setTitle] = React.useState(banner?.title ?? "");
  const [imageSrc, setImageSrc] = React.useState(banner?.image_src ?? "");
  const [imageAlt, setImageAlt] = React.useState(banner?.image_alt ?? "");
  const [link, setLink] = React.useState(banner?.link_href ?? "");
  const dates = useDates(banner?.starts_at, banner?.ends_at);
  const [errors, setErrors] = React.useState<Record<string, string | undefined>>({});
  const submit = useSubmit(onSave);
  const url = /^(\/|https:\/\/)\S+$/;
  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = {
      title: title.trim() ? undefined : "Title is required.",
      src: url.test(imageSrc.trim()) ? undefined : "Enter an image URL starting with / or https://.",
      alt: imageAlt.trim() ? undefined : "Describe the image for screen-reader users.",
      link: !link.trim() || url.test(link.trim()) ? undefined : "Links must start with / or https://.",
      dates: dates.error,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    submit.run({ title: title.trim(), image_src: imageSrc.trim(), image_alt: imageAlt.trim(), link_href: link.trim() || null, starts_at: dayStart(dates.from), ends_at: dayEnd(dates.to), enabled: banner?.enabled ?? false });
  };
  return (
    <FormShell title={banner ? `Edit ${banner.title}` : "New banner"} onSubmit={onSubmit} onCancel={onCancel} submitLabel={banner ? "Save banner" : "Create banner"} error={submit.error} saving={submit.saving}>
      <Field label="Title" required error={errors.title}>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="e.g. Fresh pomegranates this week" />
      </Field>
      <Field label="Image URL" required error={errors.src}>
        <Input value={imageSrc} onChange={(e) => setImageSrc(e.target.value)} maxLength={1000} placeholder="https://… or /images/…" />
      </Field>
      <Field label="Image description (alt text)" required error={errors.alt}>
        <Input value={imageAlt} onChange={(e) => setImageAlt(e.target.value)} maxLength={200} />
      </Field>
      <Field label="Link" error={errors.link} hint="Optional: where the banner leads, e.g. /c/fruits.">
        <Input value={link} onChange={(e) => setLink(e.target.value)} maxLength={1000} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <DateFields dates={dates} error={errors.dates} />
      </div>
    </FormShell>
  );
}
