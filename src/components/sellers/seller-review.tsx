"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Ban, CircleCheck, CircleX, RotateCcw } from "lucide-react";
import { ApiView } from "@/components/admin/api-state";
import { InlineAlert, PageHeader, StatusBadge, Timeline } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { BackLink, DocumentsGrid, Fields, OtherAnswers, ReviewSection, SectionNav, code, show } from "@/components/review/review-parts";
import { PINCODE } from "@/components/delivery-partners/partner-parts";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { sellersApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { SellerDetail } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { statusMeta } from "@/lib/status";

// Registration answers each section below shows; any other answer appears under "Other registration answers".
const SHOWN_ANSWERS = new Set([
  "shopName", "ownerName", "contactName", "businessType", "registrationNumber", "description", "productTypes", "serviceAreas",
  "businessEmail", "primaryPhone", "altPhone", "addressLine1", "addressLine2", "city", "district", "state", "pincode", "country",
  "pickupSameAsBusiness", "pickupAddress", "pickupPincode",
  "pan", "gstStatus", "gstin", "claimsOrganic", "certBody", "certNumber", "certIssueDate", "certExpiryDate",
]);

const SECTIONS = [
  { id: "identity", label: "Business & owner" },
  { id: "coverage", label: "F&V pincode" },
  { id: "contact", label: "Contact & address" },
  { id: "tax", label: "Tax & legal" },
  { id: "bank", label: "Bank & payout" },
  { id: "documents", label: "Documents" },
  { id: "answers", label: "Other answers" },
  { id: "history", label: "History" },
  { id: "decision", label: "Decision" },
];

export function SellerReviewView({ sellerId }: { sellerId: string }) {
  const params = useSearchParams();
  const fromApprovals = params.get("from") === "approvals";
  const detail = useApi(() => sellersApi.get(sellerId), [sellerId]);
  const back = fromApprovals ? { href: "/admin/sellers/approvals", label: "Back to seller approvals" } : { href: "/admin/sellers", label: "Back to sellers" };
  return (
    <>
      <BackLink href={back.href}>{back.label}</BackLink>
      <ApiView state={detail} label="Loading the seller…">
        {(seller) => <SellerReview seller={seller} onChanged={detail.reload} />}
      </ApiView>
    </>
  );
}

function SellerReview({ seller, onChanged }: { seller: SellerDetail; onChanged: () => void }) {
  const { attempt, confirm, confirmDialog } = useAdmin();
  const name = seller.shop_name ?? "this seller";
  const a = seller.registration?.answers ?? {};

  const approve = () =>
    confirm({
      title: `Approve ${name}?`,
      description: "The seller becomes Approved and their approved products can show on the storefront. Check the documents and details on this page first: the portal doesn't verify them with any outside service.",
      confirmLabel: "Approve seller",
      onConfirm: () => attempt(() => sellersApi.approve(seller.id), `${name} is approved.`, onChanged),
    });
  const reject = () =>
    confirm({
      title: `Reject ${name}'s application?`,
      description: "The application is marked Rejected with your reason. No email is sent to the applicant.",
      confirmLabel: "Reject application",
      tone: "danger",
      reason: { label: "Rejection reason", placeholder: "e.g. GST certificate doesn't match the GSTIN entered", hint: "Shown in the seller's status history and the audit log." },
      onConfirm: (reason) => attempt(() => sellersApi.reject(seller.id, reason), `${name}'s application is rejected.`, onChanged),
    });
  const suspend = () =>
    confirm({
      title: `Suspend ${name}?`,
      description: `The seller is marked Suspended and their ${seller.product_count} product(s) stop showing on the storefront. Open orders are not changed automatically.`,
      confirmLabel: "Suspend seller",
      tone: "danger",
      reason: { label: "Suspension reason", placeholder: "e.g. Repeated late dispatch" },
      onConfirm: (reason) => attempt(() => sellersApi.suspend(seller.id, reason), `${name} is suspended.`, onChanged),
    });
  const reinstate = () =>
    confirm({
      title: `Reinstate ${name}?`,
      description: "The seller returns to Approved. Products you unlisted stay unlisted until relisted on the Products page.",
      confirmLabel: "Reinstate seller",
      onConfirm: () => attempt(() => sellersApi.reinstate(seller.id), `${name} is reinstated.`, onChanged),
    });

  const actions = (
    <>
      {seller.status === "pending" && (
        <>
          <Button variant="destructive" onClick={reject}>
            <CircleX aria-hidden="true" />
            Reject
          </Button>
          <Button onClick={approve}>
            <CircleCheck aria-hidden="true" />
            Approve
          </Button>
        </>
      )}
      {seller.status === "approved" && (
        <Button variant="destructive" onClick={suspend}>
          <Ban aria-hidden="true" />
          Suspend
        </Button>
      )}
      {seller.status === "suspended" && (
        <Button variant="outline" onClick={reinstate}>
          <RotateCcw aria-hidden="true" />
          Reinstate
        </Button>
      )}
    </>
  );

  const location = [seller.city, seller.state].filter(Boolean).join(", ");
  return (
    <>
      <PageHeader
        title={seller.shop_name ?? "Unnamed shop"}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="apiSeller" value={seller.status} />
            <span>Applied {formatDate(seller.applied_at)}</span>
            {location && <span>· {location}</span>}
            <span className="font-mono text-xs">{seller.id}</span>
          </span>
        }
        actions={actions}
      />
      {seller.status === "rejected" && seller.rejection_reason && <InlineAlert tone="danger" title="Rejection reason" className="mb-5">{seller.rejection_reason}</InlineAlert>}
      {seller.status === "suspended" && seller.suspension_reason && <InlineAlert tone="danger" title="Suspension reason" className="mb-5">{seller.suspension_reason}</InlineAlert>}
      {!seller.account_active && <InlineAlert tone="warning" title="Seller account inactive" className="mb-5">The seller&apos;s sign-in account is not active.</InlineAlert>}
      {!seller.registration && (
        <InlineAlert tone="info" title="No registration answers on record" className="mb-5">
          The Seller App&apos;s saved registration wizard wasn&apos;t found for this seller, so only the stored shop, tax and bank details are shown.
        </InlineAlert>
      )}
      <SectionNav items={SECTIONS} />

      <div className="grid gap-5">
        <ReviewSection id="identity" title="Business & owner identity">
          <Fields
            items={[
              { label: "Shop name", value: show(seller.shop_name) },
              { label: "Owner name", value: show(seller.owner_name) },
              { label: "Contact person", value: show(a.contactName) },
              { label: "Business type", value: show(a.businessType) },
              { label: "Shop description", value: show(seller.shop_description ?? a.description) },
              { label: "Product types", value: show(a.productTypes) },
              { label: "Service areas", value: show(a.serviceAreas) },
              { label: "Categories chosen", value: show(seller.categories.map((c) => c.name ?? c.slug)) },
              { label: "Active products", value: seller.product_count },
              { label: "Registration step reached", value: seller.registration ? `${seller.registration.step} (saved ${seller.registration.updated_at ? formatDateTime(seller.registration.updated_at) : "—"})` : show(null) },
            ]}
          />
          <div>
            <h3 className="mb-3 text-sm font-semibold text-foreground">Seller App sign-in account</h3>
            <Fields
              items={[
                { label: "Full name", value: show(seller.account?.full_name) },
                { label: "Sign-in email", value: show(seller.account?.email) },
                { label: "Sign-in phone", value: show(seller.account?.phone) },
                { label: "Account created", value: seller.account?.created_at ? formatDateTime(seller.account.created_at) : show(null) },
                { label: "Last sign-in", value: seller.account?.last_login_at ? formatDateTime(seller.account.last_login_at) : show(null) },
              ]}
            />
          </div>
        </ReviewSection>

        <ReviewSection
          id="coverage"
          title="Fruit & vegetable delivery pincode"
          description="Each seller delivers fruits and vegetables in one approved pincode only (as in the Seller App). Customers see and order this seller's fruits and vegetables only there; other categories ship by courier to any pincode."
        >
          <SellerPincodes seller={seller} onChanged={onChanged} />
        </ReviewSection>

        <ReviewSection id="contact" title="Contact & address">
          <Fields
            items={[
              { label: "Business email", value: show(seller.email) },
              { label: "Primary phone", value: show(seller.phone) },
              { label: "Alternate phone", value: show(a.altPhone) },
              { label: "Address line 1", value: show(seller.address_line1) },
              { label: "Address line 2", value: show(a.addressLine2) },
              { label: "City", value: show(seller.city) },
              { label: "District", value: show(a.district) },
              { label: "State", value: show(seller.state) },
              { label: "PIN code", value: code(seller.pincode) },
              { label: "Country", value: show(a.country) },
              { label: "Pickup same as business address", value: show(a.pickupSameAsBusiness) },
              { label: "Pickup address", value: show(seller.pickup_address ?? a.pickupAddress) },
              { label: "Pickup PIN code", value: code(seller.pickup_pincode ?? (typeof a.pickupPincode === "string" ? a.pickupPincode : null)) },
              {
                label: "Map position",
                value:
                  seller.latitude !== null && seller.longitude !== null ? (
                    <a className="text-primary hover:underline" href={`https://www.openstreetmap.org/?mlat=${seller.latitude}&mlon=${seller.longitude}#map=16/${seller.latitude}/${seller.longitude}`} target="_blank" rel="noreferrer noopener">
                      {seller.latitude}, {seller.longitude}
                    </a>
                  ) : (
                    show(null)
                  ),
              },
            ]}
          />
        </ReviewSection>

        <ReviewSection id="tax" title="Tax & legal registration">
          <Fields
            items={[
              { label: "PAN", value: code(seller.pan_number) },
              { label: "GST status", value: show(a.gstStatus) },
              { label: "GSTIN", value: code(seller.gstin) },
              { label: "Business registration number", value: code(typeof a.registrationNumber === "string" ? a.registrationNumber : null) },
              { label: "Claims organic produce", value: show(a.claimsOrganic) },
              { label: "Organic certification body", value: show(a.certBody) },
              { label: "Organic certificate number", value: code(typeof a.certNumber === "string" ? a.certNumber : null) },
              { label: "Certificate issued", value: show(a.certIssueDate) },
              { label: "Certificate valid until", value: show(a.certExpiryDate) },
            ]}
          />
          {(typeof a.pan === "string" && a.pan && a.pan !== seller.pan_number) || (typeof a.gstin === "string" && a.gstin && a.gstin !== seller.gstin) ? (
            <InlineAlert tone="warning" title="Registration answers differ from the stored details">
              PAN in the wizard: {code(typeof a.pan === "string" ? a.pan : null)} · GSTIN in the wizard: {code(typeof a.gstin === "string" ? a.gstin : null)}
            </InlineAlert>
          ) : null}
        </ReviewSection>

        <ReviewSection id="bank" title="Bank & payout details">
          <Fields
            items={[
              { label: "Account holder", value: show(seller.bank_account_holder) },
              { label: "IFSC", value: code(seller.bank_ifsc) },
              { label: "Account number (last 4 digits)", value: code(seller.bank_account_last4) },
              { label: "Full account number", value: seller.bank_account_number_stored ? "Stored encrypted (not shown by this API)" : <span className="text-muted-foreground">Not stored: the Seller App keeps only the last 4 digits</span> },
            ]}
          />
          <p className="text-xs text-muted-foreground">Compare these with the bank proof under Documents before approving.</p>
        </ReviewSection>

        <ReviewSection id="documents" title="Uploaded verification documents" description="Previews open through short-lived private links. Replaced uploads are kept for the record.">
          <DocumentsGrid sellerId={seller.id} documents={seller.documents} viewable={seller.documents_viewable} empty="The seller hasn't uploaded any documents. Every document is optional in the Seller App for now." />
        </ReviewSection>

        <ReviewSection id="answers" title="Other registration answers" description="Anything else the seller entered in the registration wizard, exactly as saved.">
          {seller.registration ? <OtherAnswers answers={a} shown={SHOWN_ANSWERS} /> : <p className="text-sm text-muted-foreground">No registration answers on record.</p>}
        </ReviewSection>

        <ReviewSection id="history" title="Status history">
          {seller.history.length ? (
            <Timeline
              items={[...seller.history].reverse().map((h) => ({
                at: formatDateTime(h.at),
                title: (
                  <>
                    {statusMeta("apiSeller", h.from_status).label} → {statusMeta("apiSeller", h.to_status).label}
                    {h.note && <span className="text-muted-foreground"> — {h.note}</span>}
                  </>
                ),
                meta: h.by ?? undefined,
              }))}
            />
          ) : (
            <p className="text-sm text-muted-foreground">No status changes by an administrator yet.</p>
          )}
        </ReviewSection>

        <ReviewSection id="decision" title="Decision" description="Approve, or reject with a reason the seller's history and the audit log keep.">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge domain="apiSeller" value={seller.status} />
            {actions}
            {seller.status === "rejected" && <span className="text-sm text-muted-foreground">A rejected application can&apos;t be reopened here.</span>}
          </div>
        </ReviewSection>
      </div>
      {confirmDialog}
    </>
  );
}


function SellerPincodes({ seller, onChanged }: { seller: SellerDetail; onChanged: () => void }) {
  const { attempt } = useAdmin();
  const current = seller.serviceable_pincodes.length === 1 ? seller.serviceable_pincodes[0]! : "";
  const [code, setCode] = React.useState(current);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const trimmed = code.trim();
  const valid = trimmed === "" || PINCODE.test(trimmed);
  const several = seller.serviceable_pincodes.length > 1;
  const changed = several || trimmed !== current;
  const suggestions = seller.suggested_pincodes.filter((c) => c !== trimmed);
  const save = async () => {
    if (!valid) return setError("Enter a 6-digit pincode.");
    setSaving(true);
    setError(null);
    const outcome = await attempt(
      () => sellersApi.setPincodes(seller.id, trimmed ? [trimmed] : []),
      trimmed ? `Delivery pincode set to ${trimmed}.` : "Delivery pincode removed.",
      onChanged,
    );
    if (!outcome.ok) setError(outcome.error);
    setSaving(false);
  };
  return (
    <div className="grid gap-3">
      {several ? (
        <InlineAlert tone="warning" title="More than one pincode on record">
          This seller has {seller.serviceable_pincodes.join(", ")} from before the one-pincode rule. Saving keeps only the pincode below.
        </InlineAlert>
      ) : !current ? (
        <InlineAlert tone="warning" title="No pincode yet">
          This seller&apos;s fruits and vegetables aren&apos;t shown to any customer until you set their delivery pincode.
        </InlineAlert>
      ) : null}
      <div className="grid max-w-xs gap-1.5">
        <label htmlFor="seller-pincode" className="text-sm font-medium text-foreground">Delivery pincode (one per seller)</label>
        <Input
          id="seller-pincode"
          value={code}
          onChange={(e) => { setCode(e.target.value.replace(/\s/g, "")); setError(null); }}
          inputMode="numeric"
          maxLength={6}
          placeholder="e.g. 641010"
          className="font-mono"
          aria-invalid={Boolean(error) || !valid || undefined}
          aria-describedby={error ? "seller-pincode-error" : undefined}
        />
        {(error || !valid) && <p id="seller-pincode-error" className="text-sm text-destructive">{error ?? "Enter a 6-digit pincode."}</p>}
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">From their registration:</span>
          {suggestions.map((s) => (
            <Button key={s} size="sm" variant="outline" className="font-mono" onClick={() => { setCode(s); setError(null); }}>
              Use {s}
            </Button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void save()} disabled={!changed || !valid} loading={saving}>Save pincode</Button>
        {current && !several && <Button variant="outline" onClick={() => setCode("")} disabled={saving}>Clear</Button>}
        {trimmed !== current && !several && <Button variant="ghost" onClick={() => setCode(current)} disabled={saving}>Undo</Button>}
      </div>
    </div>
  );
}
