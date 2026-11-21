"use client";

import * as React from "react";
import { Pencil, Plus } from "lucide-react";
import { ApiView, RecordedOnlyNotice } from "@/components/admin/api-state";
import type { ConfirmOptions } from "@/components/admin/confirm-dialog";
import { DataTable, RowLink, type Column } from "@/components/admin/data-table";
import { Field } from "@/components/admin/field";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, DetailList, InlineAlert, LoadingState, NeedsClarification, PageHeader, SectionTitle, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { Button } from "@/components/ui/button";
import { Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, SheetContent } from "@/components/ui/dialog";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { deliveryApi } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/client";
import { useApi, type attempt as attemptFn } from "@/lib/api/hooks";
import type { DeliveryPartner, Slot, Zone, ZoneRef } from "@/lib/api/types";
import { formatDateTime, formatINR } from "@/lib/format";
import { paiseToRupeesInput, rupeesToPaise } from "@/lib/money";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

const parsePincodes = (text: string) => [...new Set(text.split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean))];

export function DeliveryView() {
  const { attempt, confirm, confirmDialog, toast } = useAdmin();
  const zonesState = useApi(() => deliveryApi.zones(), []);
  const slotsState = useApi(() => deliveryApi.slots(), []);
  const partnersState = useApi(() => deliveryApi.partners(), []);
  const zones = zonesState.data?.items ?? [];
  const [query, setQuery] = React.useState("");
  const [serviceable, setServiceable] = React.useState("");
  const [zoneFilter, setZoneFilter] = React.useState("");
  const [partnerStatus, setPartnerStatus] = React.useState("");
  const [partnerQuery, setPartnerQuery] = React.useState("");
  const [editingZone, setEditingZone] = React.useState<Zone | "new" | null>(null);
  const [editingSlot, setEditingSlot] = React.useState<Slot | "new" | null>(null);
  const [partnerId, setPartnerId] = React.useState<string | null>(null);
  const refresh = () => {
    zonesState.reload();
    slotsState.reload();
    partnersState.reload();
  };

  const zoneRows = zones.filter((z) => (!serviceable || String(z.serviceable) === serviceable) && matchesSearch(query, [z.name, ...z.pincodes]));
  const slotRows = (slotsState.data?.items ?? []).filter((s) => !zoneFilter || s.zone.id === zoneFilter);
  const partnerRows = (partnersState.data?.items ?? []).filter((p) => (!partnerStatus || p.approval_status === partnerStatus) && matchesSearch(partnerQuery, [p.name, p.vehicle_number]));

  const toggleServiceable = (z: Zone) =>
    confirm({
      title: `${z.serviceable ? "Stop" : "Start"} serving ${z.name}?`,
      description: z.serviceable ? `${z.name} is marked Not serviceable. Existing orders and slots are not changed.` : `${z.name} is marked Serviceable.`,
      confirmLabel: z.serviceable ? "Mark not serviceable" : "Mark serviceable",
      tone: z.serviceable ? "danger" : "default",
      onConfirm: () => attempt(() => deliveryApi.setServiceable(z.id, !z.serviceable), `${z.name} is ${z.serviceable ? "not serviceable" : "serviceable"}.`, zonesState.reload),
    });

  const zoneColumns: Column<Zone>[] = [
    { key: "name", header: "Zone", sortValue: (z) => z.name, cell: (z) => <div><p className="font-medium">{z.name}</p><p className="text-xs text-muted-foreground">{z.slot_count} slot{z.slot_count === 1 ? "" : "s"} · {z.partner_count} partner{z.partner_count === 1 ? "" : "s"}</p></div> },
    { key: "pincodes", header: "Pincodes", cell: (z) => <span className="line-clamp-2 max-w-[18rem] text-xs text-muted-foreground">{z.pincodes.join(", ")}</span> },
    { key: "fee", header: "Delivery fee", align: "right", sortValue: (z) => z.fee_paise, cell: (z) => formatINR(z.fee_paise) },
    { key: "min", header: "Minimum order", align: "right", sortValue: (z) => z.min_order_paise, cell: (z) => formatINR(z.min_order_paise) },
    {
      key: "serviceable",
      header: "Serviceable",
      sortValue: (z) => String(z.serviceable),
      cell: (z) => (
        <div className="flex items-center gap-2">
          <Switch checked={z.serviceable} onCheckedChange={() => toggleServiceable(z)} aria-label={`${z.name} serviceable`} />
          <StatusBadge domain="zone" value={z.serviceable} />
        </div>
      ),
    },
    { key: "edit", header: "Edit", srOnlyHeader: true, align: "right", cell: (z) => <Button size="icon-sm" variant="ghost" onClick={() => setEditingZone(z)} aria-label={`Edit ${z.name}`}><Pencil /></Button> },
  ];
  const slotColumns: Column<Slot>[] = [
    { key: "zone", header: "Zone", sortValue: (s) => s.zone.name, cell: (s) => s.zone.name },
    { key: "label", header: "Slot", sortValue: (s) => s.label, cell: (s) => <span className="font-medium">{s.label}</span> },
    { key: "window", header: "Window (IST)", sortValue: (s) => s.starts_at, cell: (s) => `${s.starts_at} – ${s.ends_at}` },
    { key: "capacity", header: "Capacity", align: "right", sortValue: (s) => s.capacity, cell: (s) => s.capacity },
    { key: "booked", header: "Booked", cell: (s) => <span title={s.booked.reason} className="text-xs text-muted-foreground">Not tracked yet</span> },
    { key: "enabled", header: "Offered", sortValue: (s) => String(s.enabled), cell: (s) => <StatusBadge domain="enabled" value={s.enabled} /> },
    { key: "edit", header: "Edit", srOnlyHeader: true, align: "right", cell: (s) => <Button size="icon-sm" variant="ghost" onClick={() => setEditingSlot(s)} aria-label={`Edit ${s.label} in ${s.zone.name}`}><Pencil /></Button> },
  ];
  const partnerColumns: Column<DeliveryPartner>[] = [
    { key: "name", header: "Partner", sortValue: (p) => p.name, cell: (p) => <RowLink onClick={() => setPartnerId(p.id)} sub={p.phone ?? undefined}>{p.name}</RowLink> },
    { key: "vehicle", header: "Vehicle", sortValue: (p) => p.vehicle_type, cell: (p) => <div><p className="capitalize">{p.vehicle_type}</p><p className="text-xs text-muted-foreground">{p.vehicle_number}</p></div> },
    { key: "zones", header: "Zones", cell: (p) => (p.zones.length ? p.zones.map((z) => z.name).join(", ") : <span className="text-muted-foreground">None</span>) },
    { key: "active", header: "In progress", align: "right", sortValue: (p) => p.active_deliveries, cell: (p) => p.active_deliveries },
    { key: "delivered", header: "Delivered", align: "right", sortValue: (p) => p.delivered_count, cell: (p) => p.delivered_count },
    { key: "availability", header: "Availability", sortValue: (p) => p.availability_status, cell: (p) => <StatusBadge domain="apiAvailability" value={p.availability_status} /> },
    { key: "status", header: "Approval", sortValue: (p) => p.approval_status, cell: (p) => <StatusBadge domain="apiPartner" value={p.approval_status} /> },
  ];

  return (
    <>
      <PageHeader title="Delivery" description="Delivery zones with fees, minimum orders and serviceability; delivery slots and capacity; and the Delivery app's partners." />
      <Tabs defaultValue="zones">
        <TabsList aria-label="Delivery sections">
          <TabsTrigger value="zones">Zones ({zonesState.data?.items.length ?? "…"})</TabsTrigger>
          <TabsTrigger value="slots">Slots &amp; capacity ({slotsState.data?.items.length ?? "…"})</TabsTrigger>
          <TabsTrigger value="partners">Partners ({partnersState.data?.total ?? "…"})</TabsTrigger>
        </TabsList>
        <TabsContent value="zones">
          <RecordedOnlyNotice>Checkout keeps its own delivery fee for now: zones, fees and minimum orders saved here aren&apos;t applied to orders yet.</RecordedOnlyNotice>
          <Card actions={<Button onClick={() => setEditingZone("new")}><Plus aria-hidden="true" />New zone</Button>}>
            <Toolbar>
              <SearchField label="Search zones" placeholder="Zone name or pincode" value={query} onChange={setQuery} />
              <FilterSelect label="Serviceability" value={serviceable} onChange={setServiceable} options={statusOptions("zone")} />
              <ClearFilters active={Boolean(query || serviceable)} onClear={() => { setQuery(""); setServiceable(""); }} />
            </Toolbar>
            <ApiView state={zonesState} label="Loading zones…">
              {() => <DataTable caption="Delivery zones" rows={zoneRows} columns={zoneColumns} getRowId={(z) => z.id} initialSort={{ key: "name", direction: "asc" }} resetKey={`${query}|${serviceable}`} minWidth={960} emptyTitle="No zones yet" emptyDescription="Add a zone with its pincodes, fee and minimum order." />}
            </ApiView>
          </Card>
          <div className="mt-4">
            <NeedsClarification refId="Q-DELIVERY-FEES">Whether fees vary by order value, distance, weight or slot, and whether free delivery applies above a threshold, is not specified. A pincode can belong to only one zone.</NeedsClarification>
          </div>
        </TabsContent>
        <TabsContent value="slots">
          <RecordedOnlyNotice>Checkout records the slot a customer picks as text; slots aren&apos;t booked against capacity yet.</RecordedOnlyNotice>
          <Card actions={<Button onClick={() => setEditingSlot("new")} disabled={!zones.length}><Plus aria-hidden="true" />New slot</Button>}>
            <Toolbar>
              <FilterSelect label="Zone" value={zoneFilter} onChange={setZoneFilter} options={zones.map((z) => ({ value: z.id, label: z.name }))} />
              <ClearFilters active={Boolean(zoneFilter)} onClear={() => setZoneFilter("")} />
            </Toolbar>
            <ApiView state={slotsState} label="Loading slots…">
              {() => <DataTable caption="Delivery slots" rows={slotRows} columns={slotColumns} getRowId={(s) => s.id} initialSort={{ key: "zone", direction: "asc" }} resetKey={zoneFilter} pageSize={10} emptyTitle="No slots yet" emptyDescription={zones.length ? "Add a delivery window to a zone." : "Create a zone first."} />}
            </ApiView>
          </Card>
          <div className="mt-4">
            <NeedsClarification refId="Q-CAPACITY">How capacity is enforced (blocking checkout, waitlists, overbooking) and whether slots differ by day are not specified.</NeedsClarification>
          </div>
        </TabsContent>
        <TabsContent value="partners">
          <InlineAlert tone="info" title="Partners register in the Delivery app" className="mb-5">
            Approval is recorded here; the Delivery app doesn&apos;t check it before a partner takes orders yet. Contact details and document numbers are masked.
          </InlineAlert>
          <Card>
            <Toolbar>
              <SearchField label="Search partners" placeholder="Name or vehicle number" value={partnerQuery} onChange={setPartnerQuery} />
              <FilterSelect label="Approval" value={partnerStatus} onChange={setPartnerStatus} options={statusOptions("apiPartner")} />
              <ClearFilters active={Boolean(partnerQuery || partnerStatus)} onClear={() => { setPartnerQuery(""); setPartnerStatus(""); }} />
            </Toolbar>
            <ApiView state={partnersState} label="Loading partners…">
              {() => <DataTable caption="Delivery partners" rows={partnerRows} columns={partnerColumns} getRowId={(p) => p.id} initialSort={{ key: "name", direction: "asc" }} resetKey={`${partnerQuery}|${partnerStatus}`} minWidth={900} emptyTitle="No partners" />}
            </ApiView>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={editingZone !== null} onOpenChange={(o) => !o && setEditingZone(null)}>
        {editingZone !== null && (
          <ZoneForm
            zone={editingZone === "new" ? null : editingZone}
            onCancel={() => setEditingZone(null)}
            onSave={async (body) => {
              try {
                const saved = editingZone === "new" ? await deliveryApi.createZone(body) : await deliveryApi.updateZone(editingZone.id, body);
                toast.success(`Zone ${saved.name} saved.`);
                setEditingZone(null);
                refresh();
                return null;
              } catch (error) {
                return errorMessage(error);
              }
            }}
          />
        )}
      </Dialog>
      <Dialog open={editingSlot !== null} onOpenChange={(o) => !o && setEditingSlot(null)}>
        {editingSlot !== null && (
          <SlotForm
            slot={editingSlot === "new" ? null : editingSlot}
            zones={zones}
            onCancel={() => setEditingSlot(null)}
            onSave={async (body) => {
              try {
                const saved = editingSlot === "new" ? await deliveryApi.createSlot(body) : await deliveryApi.updateSlot(editingSlot.id, { label: body.label, capacity: body.capacity, enabled: body.enabled });
                toast.success(`Slot ${saved.label} in ${saved.zone.name} saved.`);
                setEditingSlot(null);
                refresh();
                return null;
              } catch (error) {
                return errorMessage(error);
              }
            }}
          />
        )}
      </Dialog>
      <PartnerDrawer partnerId={partnerId} zones={zones} onClose={() => setPartnerId(null)} onChanged={refresh} attempt={attempt} confirm={confirm} />
      {confirmDialog}
    </>
  );
}

function ZoneForm({ zone, onSave, onCancel }: { zone: Zone | null; onSave: (body: { name: string; pincodes: string[]; fee_paise: number; min_order_paise: number }) => Promise<string | null>; onCancel: () => void }) {
  const [name, setName] = React.useState(zone?.name ?? "");
  const [pincodes, setPincodes] = React.useState(zone?.pincodes.join(", ") ?? "");
  const [fee, setFee] = React.useState(zone ? paiseToRupeesInput(zone.fee_paise) : "");
  const [min, setMin] = React.useState(zone ? paiseToRupeesInput(zone.min_order_paise) : "");
  const [errors, setErrors] = React.useState<Record<string, string | undefined>>({});
  const [failure, setFailure] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const codes = parsePincodes(pincodes);
    const feePaise = rupeesToPaise(fee);
    const minPaise = rupeesToPaise(min);
    const bad = codes.filter((c) => !/^[1-9][0-9]{5}$/.test(c));
    const next = {
      name: name.trim() ? undefined : "Enter a zone name.",
      pincodes: !codes.length ? "Add at least one pincode." : bad.length ? `Not a 6-digit pincode: ${bad.slice(0, 3).join(", ")}` : codes.length > 500 ? "At most 500 pincodes per zone." : undefined,
      fee: feePaise === null ? "Enter an amount in rupees, zero or more (up to 2 decimals)." : undefined,
      min: minPaise === null ? "Enter an amount in rupees, zero or more (up to 2 decimals)." : undefined,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean) || feePaise === null || minPaise === null) return;
    setSaving(true);
    setFailure(await onSave({ name: name.trim(), pincodes: codes, fee_paise: feePaise, min_order_paise: minPaise }));
    setSaving(false);
  };
  return (
    <DialogContent>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <DialogHeader>
          <DialogTitle>{zone ? `Edit ${zone.name}` : "New delivery zone"}</DialogTitle>
          <DialogDescription>Values in rupees (₹). A pincode can belong to only one zone.</DialogDescription>
        </DialogHeader>
        {failure && <InlineAlert tone="danger" title="Not saved">{failure}</InlineAlert>}
        <Field label="Zone name" required error={errors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Chennai South" />
        </Field>
        <Field label="Pincodes" required error={errors.pincodes} hint="Separate with commas, spaces or new lines.">
          <Textarea value={pincodes} onChange={(e) => setPincodes(e.target.value)} placeholder="600041, 600042" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Delivery fee (₹)" required error={errors.fee}>
            <Input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="e.g. 35" />
          </Field>
          <Field label="Minimum order (₹)" required error={errors.min}>
            <Input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder="e.g. 199" />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button type="submit" loading={saving}>{zone ? "Save zone" : "Create zone"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function SlotForm({ slot, zones, onSave, onCancel }: { slot: Slot | null; zones: Zone[]; onSave: (body: { zone_id: string; label: string; starts_at: string; ends_at: string; capacity: number; enabled: boolean }) => Promise<string | null>; onCancel: () => void }) {
  const [zoneId, setZoneId] = React.useState(slot?.zone.id ?? zones[0]?.id ?? "");
  const [label, setLabel] = React.useState(slot?.label ?? "");
  const [start, setStart] = React.useState(slot?.starts_at ?? "07:00");
  const [end, setEnd] = React.useState(slot?.ends_at ?? "10:00");
  const [capacity, setCapacity] = React.useState(String(slot?.capacity ?? ""));
  const [enabled, setEnabled] = React.useState(slot?.enabled ?? true);
  const [errors, setErrors] = React.useState<Record<string, string | undefined>>({});
  const [failure, setFailure] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const next = {
      zone: zoneId ? undefined : "Choose a zone.",
      label: label.trim() ? undefined : "Enter a label, e.g. Morning.",
      window: !slot && end <= start ? "The slot must end after it starts." : undefined,
      capacity: /^\d{1,6}$/.test(capacity.trim()) ? undefined : "Enter a whole number, zero or more.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setSaving(true);
    setFailure(await onSave({ zone_id: zoneId, label: label.trim(), starts_at: start, ends_at: end, capacity: Number(capacity), enabled }));
    setSaving(false);
  };
  return (
    <DialogContent>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <DialogHeader>
          <DialogTitle>{slot ? `Edit ${slot.label}` : "New delivery slot"}</DialogTitle>
          <DialogDescription>{slot ? `${slot.zone.name} · ${slot.starts_at} – ${slot.ends_at} (the window can't be changed; add a new slot instead)` : "Times are IST."}</DialogDescription>
        </DialogHeader>
        {failure && <InlineAlert tone="danger" title="Not saved">{failure}</InlineAlert>}
        {!slot && (
          <Field label="Zone" required error={errors.zone}>
            <NativeSelect value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
              {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
            </NativeSelect>
          </Field>
        )}
        <Field label="Label" required error={errors.label}>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} placeholder="e.g. Morning" />
        </Field>
        {!slot && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts" required error={errors.window}>
              <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label="Ends" required>
              <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </Field>
          </div>
        )}
        <Field label="Capacity (orders)" required error={errors.capacity}>
          <Input inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="e.g. 40" />
        </Field>
        <label className="flex items-center gap-3 text-sm">
          <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Offer this slot" />
          Offer this slot
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button type="submit" loading={saving}>{slot ? "Save slot" : "Create slot"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function PartnerDrawer({ partnerId, zones, onClose, onChanged, attempt, confirm }: { partnerId: string | null; zones: Zone[]; onClose: () => void; onChanged: () => void; attempt: typeof attemptFn; confirm: (o: ConfirmOptions) => void }) {
  const detail = useApi(() => (partnerId ? deliveryApi.partner(partnerId) : Promise.resolve(null)), [partnerId]);
  const p = detail.data && detail.data.id === partnerId ? detail.data : null;
  const changed = () => {
    detail.reload();
    onChanged();
  };
  const decide = (decision: "approve" | "reject") =>
    p &&
    confirm({
      title: `${decision === "approve" ? "Approve" : "Reject"} ${p.name}?`,
      description: decision === "approve" ? "Records that the partner's documents were checked. The Delivery app doesn't enforce approval yet." : "Records the rejection with your reason. A partner with a delivery in progress can't be rejected.",
      confirmLabel: decision === "approve" ? "Approve partner" : "Reject partner",
      tone: decision === "reject" ? "danger" : "default",
      reason: decision === "reject" ? { label: "Reason", placeholder: "e.g. Driving licence has expired" } : undefined,
      onConfirm: (reason) => attempt(() => (decision === "approve" ? deliveryApi.approvePartner(p.id) : deliveryApi.rejectPartner(p.id, reason)), `${p.name} is ${decision === "approve" ? "approved" : "rejected"}.`, changed),
    });
  return (
    <Dialog open={Boolean(partnerId)} onOpenChange={(o) => !o && onClose()}>
      {partnerId && (
        <SheetContent title={p?.name ?? "Delivery partner"} description={p ? `${p.vehicle_type} · ${p.vehicle_number}` : undefined}>
          {p ? (
            <div className="grid gap-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <StatusBadge domain="apiPartner" value={p.approval_status} />
                  <StatusBadge domain="apiAvailability" value={p.availability_status} />
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.approval_status !== "approved" && <Button onClick={() => decide("approve")}>Approve</Button>}
                  {p.approval_status !== "rejected" && <Button variant="destructive" onClick={() => decide("reject")}>Reject</Button>}
                </div>
              </div>
              <DetailList
                items={[
                  { label: "Email (masked)", value: p.email ?? "—" },
                  { label: "Phone (masked)", value: p.phone ?? "—" },
                  { label: "Driving licence (masked)", value: p.driving_license ?? "—" },
                  { label: "Identity", value: p.identity },
                  { label: "Bank account", value: `${p.bank_account} · ${p.ifsc_code}` },
                  { label: "Registered", value: formatDateTime(p.created_at) },
                  { label: "Last sign-in", value: p.last_login_at ? formatDateTime(p.last_login_at) : "Never" },
                  { label: "Deliveries", value: `${p.active_deliveries} in progress · ${p.delivered_count} delivered` },
                ]}
              />
              <PartnerZones key={p.zones.map((z) => z.id).join("|")} partnerId={p.id} current={p.zones} zones={zones} attempt={attempt} onChanged={changed} />
              <section>
                <SectionTitle>Recent deliveries</SectionTitle>
                {p.assignments.length ? (
                  <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                    {p.assignments.map((a) => (
                      <li key={a.seller_order_number} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
                        <span className="font-medium">{a.seller_order_number}</span>
                        <span className="text-xs text-muted-foreground">{a.pincode} · {a.assigned_at ? formatDateTime(a.assigned_at) : "—"}</span>
                        <StatusBadge domain="apiDelivery" value={a.delivery_status} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No deliveries assigned yet.</p>
                )}
              </section>
            </div>
          ) : detail.error ? (
            <InlineAlert tone="danger" title="Couldn't load this partner">{detail.error}</InlineAlert>
          ) : (
            <LoadingState />
          )}
        </SheetContent>
      )}
    </Dialog>
  );
}

function PartnerZones({ partnerId, current, zones, attempt, onChanged }: { partnerId: string; current: ZoneRef[]; zones: Zone[]; attempt: typeof attemptFn; onChanged: () => void }) {
  const { toast } = useAdmin();
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set(current.map((z) => z.id)));
  const [saving, setSaving] = React.useState(false);
  const dirty = selected.size !== current.length || current.some((z) => !selected.has(z.id));
  const save = async () => {
    setSaving(true);
    const outcome = await attempt(() => deliveryApi.setPartnerZones(partnerId, [...selected]), "The partner's zones are saved.", onChanged);
    if (outcome.ok) toast.success(outcome.message);
    else toast.error(outcome.error);
    setSaving(false);
  };
  return (
    <section>
      <SectionTitle>Zones covered</SectionTitle>
      {zones.length ? (
        <>
          <ul className="grid gap-2 sm:grid-cols-2">
            {zones.map((z) => (
              <li key={z.id}>
                <label className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={selected.has(z.id)}
                    onChange={(e) =>
                      setSelected((s) => {
                        const next = new Set(s);
                        if (e.target.checked) next.add(z.id);
                        else next.delete(z.id);
                        return next;
                      })
                    }
                  />
                  {z.name}
                </label>
              </li>
            ))}
          </ul>
          <Button className="mt-3" variant="outline" size="sm" onClick={save} disabled={!dirty} loading={saving}>Save zones</Button>
          <p className="mt-2 text-xs text-muted-foreground">Recorded only: assignment of orders to partners doesn&apos;t use zones yet.</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Create delivery zones first.</p>
      )}
    </section>
  );
}
