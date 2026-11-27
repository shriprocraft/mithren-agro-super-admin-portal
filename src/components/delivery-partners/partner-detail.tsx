"use client";

import * as React from "react";
import { Ban, KeyRound, Pencil, ShieldCheck } from "lucide-react";
import { ApiView } from "@/components/admin/api-state";
import { InlineAlert, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { BackLink, Fields, NotProvided, ReviewSection, SectionNav, code, show } from "@/components/review/review-parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deliveryPartnersApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { PartnerCredentials, ProvisionedPartnerDetail } from "@/lib/api/types";
import { formatDateTime, humanize } from "@/lib/format";
import { CredentialCard, PincodeInput } from "./partner-parts";
import { PartnerForm, bodyOf, errorsFrom, valuesOf } from "./partner-form";

const VEHICLES: Record<string, string> = { bike: "Bike", scooter: "Scooter", ev: "Electric vehicle" };
const SECTIONS = [
  { id: "access", label: "Access" },
  { id: "login", label: "Login & contact" },
  { id: "coverage", label: "Pincodes" },
  { id: "vehicle", label: "Vehicle & ID" },
  { id: "deliveries", label: "Deliveries" },
];

export function PartnerDetailView({ partnerId }: { partnerId: string }) {
  const detail = useApi(() => deliveryPartnersApi.get(partnerId), [partnerId]);
  return (
    <>
      <BackLink href="/admin/delivery-partners">Back to delivery partners</BackLink>
      <ApiView state={detail} label="Loading the delivery partner…">
        {(partner) => <PartnerDetail partner={partner} onChanged={detail.reload} />}
      </ApiView>
    </>
  );
}

function PartnerDetail({ partner, onChanged }: { partner: ProvisionedPartnerDetail; onChanged: () => void }) {
  const { attempt, confirm, confirmDialog } = useAdmin();
  const [issued, setIssued] = React.useState<PartnerCredentials | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [editErrors, setEditErrors] = React.useState<ReturnType<typeof errorsFrom>>({});
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [pincodes, setPincodes] = React.useState(partner.pincodes);
  const [savingCodes, setSavingCodes] = React.useState(false);
  const [codesError, setCodesError] = React.useState<string | null>(null);
  const name = partner.full_name;
  const suspended = partner.account_status === "suspended";
  const codesChanged = [...pincodes].sort().join() !== [...partner.pincodes].sort().join();

  const suspend = () =>
    confirm({
      title: `Suspend ${name}'s access?`,
      description: "They are signed out of the Delivery Portal at once and can't sign in again until you reactivate them. Deliveries already assigned stay assigned.",
      confirmLabel: "Suspend access",
      tone: "danger",
      reason: { label: "Reason", placeholder: "e.g. Licence expired", hint: "Recorded in the audit log." },
      onConfirm: (reason) => attempt(() => deliveryPartnersApi.setAccess(partner.id, "suspended", reason), `${name}'s access is suspended.`, onChanged),
    });
  const activate = () =>
    confirm({
      title: `Reactivate ${name}'s access?`,
      description: "They can sign in to the Delivery Portal again with their current password.",
      confirmLabel: "Reactivate access",
      onConfirm: () => attempt(() => deliveryPartnersApi.setAccess(partner.id, "active"), `${name} can sign in again.`, onChanged),
    });
  const reset = () =>
    confirm({
      title: `Reset ${name}'s password?`,
      description: "A new strong temporary password is generated and shown once. Their current password stops working and every signed-in device is signed out.",
      confirmLabel: "Reset password",
      tone: "danger",
      onConfirm: () =>
        attempt(() => deliveryPartnersApi.resetPassword(partner.id), `${name}'s password is reset.`, (result) => {
          setIssued(result.credentials);
          onChanged();
          window.scrollTo({ top: 0 });
        }),
    });

  const saveCodes = async () => {
    setSavingCodes(true);
    setCodesError(null);
    const outcome = await attempt(() => deliveryPartnersApi.update(partner.id, { pincodes }), "Serviceable pincodes saved.", onChanged);
    if (!outcome.ok) setCodesError(outcome.error);
    setSavingCodes(false);
  };

  return (
    <>
      <PageHeader
        title={name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="partnerAccess" value={partner.account_status} />
            <span className="font-mono">{partner.email ?? partner.phone}</span>
            <span>· {partner.pincodes.length} pincode{partner.pincodes.length === 1 ? "" : "s"}</span>
            <span>· {partner.active_orders} active deliver{partner.active_orders === 1 ? "y" : "ies"}</span>
          </span>
        }
        actions={
          <>
            <Button variant="outline" onClick={() => { setEditErrors({}); setEditing(true); }}><Pencil aria-hidden="true" />Edit details</Button>
            <Button variant="outline" onClick={reset}><KeyRound aria-hidden="true" />Reset password</Button>
            {suspended ? (
              <Button onClick={activate}><ShieldCheck aria-hidden="true" />Reactivate access</Button>
            ) : (
              <Button variant="destructive" onClick={suspend}><Ban aria-hidden="true" />Suspend access</Button>
            )}
          </>
        }
      />
      {issued && (
        <div className="mb-5">
          <CredentialCard name={name} credentials={issued} title="New Delivery Portal password" onDone={() => setIssued(null)} />
        </div>
      )}
      {suspended && (
        <InlineAlert tone="danger" title="Access suspended" className="mb-5">
          {name} can&apos;t sign in to the Delivery Portal{partner.account_status_changed_at ? ` (since ${formatDateTime(partner.account_status_changed_at)})` : ""}. The reason is in the audit log.
        </InlineAlert>
      )}
      {!partner.provisioned_by_admin && (
        <InlineAlert tone="info" title="Registered through the Delivery app" className="mb-5">
          This partner signed up before public registration closed. Only partners you approve and keep active can sign in.
        </InlineAlert>
      )}
      <SectionNav items={SECTIONS} />

      <div className="grid gap-5">
        <ReviewSection id="access" title="Access">
          <Fields
            items={[
              { label: "Delivery Portal access", value: <StatusBadge domain="partnerAccess" value={partner.account_status} /> },
              { label: "Approval", value: humanize(partner.approval_status) },
              { label: "Must change password", value: partner.must_change_password ? "Yes (issued by an administrator)" : "No" },
              { label: "Password last set", value: partner.password_changed_at ? formatDateTime(partner.password_changed_at) : <NotProvided /> },
              { label: "Last sign-in", value: partner.last_login_at ? formatDateTime(partner.last_login_at) : "Never" },
              { label: "Locked after wrong passwords", value: partner.locked_until ? `Until ${formatDateTime(partner.locked_until)} (a password reset unlocks it)` : "No" },
              { label: "Availability", value: humanize(partner.availability_status) },
            ]}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={reset}><KeyRound aria-hidden="true" />Reset password</Button>
            {suspended ? (
              <Button onClick={activate}><ShieldCheck aria-hidden="true" />Reactivate access</Button>
            ) : (
              <Button variant="destructive" onClick={suspend}><Ban aria-hidden="true" />Suspend access</Button>
            )}
          </div>
        </ReviewSection>

        <ReviewSection id="login" title="Login & contact">
          <Fields
            items={[
              { label: "Full name", value: show(partner.full_name) },
              { label: "Email (Delivery Portal login ID)", value: code(partner.email) },
              { label: "Mobile number", value: code(partner.phone) },
              { label: "Added", value: `${formatDateTime(partner.created_at)}${partner.created_by ? ` by ${partner.created_by}` : ""}` },
            ]}
          />
        </ReviewSection>

        <ReviewSection id="coverage" title="Serviceable pincodes" description="Orders delivering to these pincodes can go to this partner.">
          <PincodeInput id="partner-pincodes" value={pincodes} onChange={(next) => { setPincodes(next); setCodesError(null); }} invalid={Boolean(codesError)} />
          {codesError && <p className="text-sm text-destructive">{codesError}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void saveCodes()} disabled={!codesChanged || !pincodes.length} loading={savingCodes}>Save pincodes</Button>
            {codesChanged && <Button variant="outline" onClick={() => setPincodes(partner.pincodes)} disabled={savingCodes}>Undo changes</Button>}
            {!pincodes.length && <span className="self-center text-sm text-muted-foreground">Keep at least one pincode.</span>}
          </div>
        </ReviewSection>

        <ReviewSection id="vehicle" title="Vehicle & ID">
          <Fields
            items={[
              { label: "Vehicle type", value: partner.vehicle_type ? VEHICLES[partner.vehicle_type] ?? partner.vehicle_type : <NotProvided /> },
              { label: "Vehicle registration number", value: code(partner.vehicle_number) },
              { label: "Driving licence number", value: code(partner.driving_license_number) },
              { label: "Offline ID / licence note", value: show(partner.offline_id_note) },
              { label: "ID type and last 4", value: partner.identity_type && partner.identity_last4 ? `${partner.identity_type.toUpperCase()} ····${partner.identity_last4}` : <NotProvided /> },
              { label: "Bank account (last 4) and IFSC", value: partner.bank_account_last4 ? `····${partner.bank_account_last4}${partner.ifsc_code ? ` · ${partner.ifsc_code}` : ""}` : <NotProvided /> },
            ]}
          />
          <p className="text-xs text-muted-foreground">Bank and ID numbers are only ever stored as their last 4 characters.</p>
        </ReviewSection>

        <ReviewSection id="deliveries" title="Recent deliveries">
          {partner.assignments.length ? (
            <div className="relative overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[560px] text-sm">
                <caption className="sr-only">Recent deliveries</caption>
                <thead className="bg-secondary/70 text-left text-[13px] font-semibold text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2">Order</th>
                    <th scope="col" className="px-3 py-2">Pincode</th>
                    <th scope="col" className="px-3 py-2">Status</th>
                    <th scope="col" className="px-3 py-2">Assigned</th>
                    <th scope="col" className="px-3 py-2">Delivered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {partner.assignments.map((a) => (
                    <tr key={a.seller_order_number}>
                      <td className="px-3 py-2 font-mono text-xs">{a.seller_order_number}{a.customer_order_number ? ` (${a.customer_order_number})` : ""}</td>
                      <td className="px-3 py-2 font-mono text-xs">{a.pincode}</td>
                      <td className="px-3 py-2">{humanize(a.delivery_status)}</td>
                      <td className="px-3 py-2">{a.assigned_at ? formatDateTime(a.assigned_at) : "—"}</td>
                      <td className="px-3 py-2">{a.delivered_at ? formatDateTime(a.delivered_at) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No deliveries assigned yet.</p>
          )}
          <p className="text-sm text-muted-foreground">{partner.delivered_orders} delivered in total.</p>
        </ReviewSection>
      </div>

      <Dialog open={editing} onOpenChange={setEditing}>
        {editing && (
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Edit {name}</DialogTitle>
              <DialogDescription>Changing the email changes the partner&apos;s Delivery Portal login ID.</DialogDescription>
            </DialogHeader>
            <PartnerForm
              mode="edit"
              initial={valuesOf(partner)}
              saving={savingEdit}
              errors={editErrors}
              submitLabel="Save changes"
              onCancel={() => setEditing(false)}
              onSubmit={async (values) => {
                setSavingEdit(true);
                try {
                  await deliveryPartnersApi.update(partner.id, bodyOf(values, "edit"));
                  setEditing(false);
                  onChanged();
                } catch (e) {
                  setEditErrors(errorsFrom(e));
                } finally {
                  setSavingEdit(false);
                }
              }}
            />
          </DialogContent>
        )}
      </Dialog>
      {confirmDialog}
    </>
  );
}
