"use client";

import * as React from "react";
import { Ban, CircleCheck, CircleX, RotateCcw } from "lucide-react";
import type { ConfirmOptions } from "@/components/admin/confirm-dialog";
import { DetailList, InlineAlert, LoadingState, SectionTitle, StatusBadge, Timeline } from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, SheetContent } from "@/components/ui/dialog";
import { sellersApi } from "@/lib/api/admin";
import { useApi, type attempt as attemptFn } from "@/lib/api/hooks";
import type { SellerDetail as SellerDetailData } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { statusMeta } from "@/lib/status";

interface Props {
  sellerId: string | null;
  onClose: () => void;
  /** Called after a successful change, so the list refreshes too. */
  onChanged: () => void;
  attempt: typeof attemptFn;
  confirm: (options: ConfirmOptions) => void;
}

export function SellerDetailDrawer({ sellerId, onClose, onChanged, attempt, confirm }: Props) {
  const detail = useApi(() => (sellerId ? sellersApi.get(sellerId) : Promise.resolve(null)), [sellerId]);
  const seller = detail.data && detail.data.id === sellerId ? detail.data : null;
  const changed = () => {
    detail.reload();
    onChanged();
  };
  return (
    <Dialog open={Boolean(sellerId)} onOpenChange={(o) => !o && onClose()}>
      {sellerId && (
        <SheetContent title={seller?.shop_name ?? "Seller"} description={seller ? `${seller.id} · ${[seller.city, seller.state].filter(Boolean).join(", ")}` : sellerId}>
          {seller ? (
            <SellerDetail seller={seller} attempt={attempt} confirm={confirm} onChanged={changed} />
          ) : detail.error ? (
            <InlineAlert tone="danger" title="Couldn't load this seller">{detail.error}</InlineAlert>
          ) : (
            <LoadingState />
          )}
        </SheetContent>
      )}
    </Dialog>
  );
}

function SellerDetail({ seller, attempt, confirm, onChanged }: { seller: SellerDetailData } & Pick<Props, "attempt" | "confirm" | "onChanged">) {
  const name = seller.shop_name ?? "this seller";

  const approve = () =>
    confirm({
      title: `Approve ${name}?`,
      description: "The seller becomes Approved and their approved products can show on the storefront. No KYC, bank or identity verification is performed by the portal.",
      confirmLabel: "Approve seller",
      onConfirm: () => attempt(() => sellersApi.approve(seller.id), `${name} is approved.`, onChanged),
    });
  const reject = () =>
    confirm({
      title: `Reject ${name}'s application?`,
      description: "The application is marked Rejected with your reason. No email is sent to the applicant.",
      confirmLabel: "Reject application",
      tone: "danger",
      reason: { label: "Rejection reason", placeholder: "e.g. Business registration document is illegible", hint: "Shown in the seller's status history and the audit log." },
      onConfirm: (reason) => attempt(() => sellersApi.reject(seller.id, reason), `${name}'s application is rejected.`, onChanged),
    });
  const suspend = () =>
    confirm({
      title: `Suspend ${name}?`,
      description: `The seller is marked Suspended and their ${seller.product_count} product(s) stop showing on the storefront. Open orders are not changed automatically (Q-SUSPENSION).`,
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

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusBadge domain="apiSeller" value={seller.status} />
        <div className="flex flex-wrap gap-2">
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
        </div>
      </div>
      {seller.status === "rejected" && seller.rejection_reason && <InlineAlert tone="danger" title="Rejection reason">{seller.rejection_reason}</InlineAlert>}
      {seller.status === "suspended" && seller.suspension_reason && <InlineAlert tone="danger" title="Suspension reason">{seller.suspension_reason}</InlineAlert>}
      {!seller.account_active && <InlineAlert tone="warning" title="Seller account inactive">The seller&apos;s sign-in account is not active.</InlineAlert>}

      <DetailList
        items={[
          { label: "Owner", value: seller.owner_name ?? "—" },
          { label: "Email (masked)", value: seller.email ?? "—" },
          { label: "Phone (masked)", value: seller.phone ?? "—" },
          { label: "Applied", value: formatDate(seller.applied_at) },
          { label: "Address", value: [seller.address_line1, seller.city, seller.state, seller.pincode].filter(Boolean).join(", ") || "—" },
          { label: "Products", value: seller.product_count },
        ]}
      />

      <section>
        <SectionTitle>Tax and bank details (masked)</SectionTitle>
        <DetailList
          items={[
            { label: "PAN", value: seller.pan_number ?? "Not given" },
            { label: "GSTIN", value: seller.gstin ?? "Not given" },
            { label: "Account holder", value: seller.bank_account_holder ?? "Not given" },
            { label: "IFSC", value: seller.bank_ifsc ?? "Not given" },
            { label: "Account number", value: seller.bank_account_last4 ? `••••${seller.bank_account_last4}` : "Not given" },
          ]}
        />
        <p className="mt-2 text-xs text-muted-foreground">No document is verified by the portal; what approval requires is not specified (Q-SELLER-APPROVAL).</p>
      </section>

      <section>
        <SectionTitle>Status history</SectionTitle>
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
      </section>
    </div>
  );
}
