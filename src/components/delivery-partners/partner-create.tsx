"use client";

import * as React from "react";
import Link from "next/link";
import { Card, PageHeader } from "@/components/admin/primitives";
import { BackLink } from "@/components/review/review-parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { deliveryPartnersApi } from "@/lib/api/admin";
import type { PartnerWithCredentials } from "@/lib/api/types";
import { CredentialCard } from "./partner-parts";
import { PartnerForm, bodyOf, emptyPartner, errorsFrom } from "./partner-form";

export function PartnerCreateView() {
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<ReturnType<typeof errorsFrom>>({});
  const [created, setCreated] = React.useState<PartnerWithCredentials | null>(null);
  const [formKey, setFormKey] = React.useState(0);

  // The credentials exist only in this page's memory: warn before leaving while they're on screen.
  React.useEffect(() => {
    if (!created) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [created]);

  if (created) {
    const p = created.partner;
    return (
      <>
        <BackLink href="/admin/delivery-partners">Back to delivery partners</BackLink>
        <PageHeader title={`${p.full_name} can now sign in`} description={`Delivery partner created with ${p.pincodes.length} serviceable pincode${p.pincodes.length === 1 ? "" : "s"}.`} />
        <CredentialCard name={p.full_name} credentials={created.credentials} title="Delivery Portal login details" />
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href={`/admin/delivery-partners/${encodeURIComponent(p.id)}`} className={buttonVariants()}>Open {p.full_name}&apos;s page</Link>
          <Button variant="outline" onClick={() => { setCreated(null); setErrors({}); setFormKey((k) => k + 1); }}>Add another partner</Button>
        </div>
      </>
    );
  }

  return (
    <>
      <BackLink href="/admin/delivery-partners">Back to delivery partners</BackLink>
      <PageHeader title="Add delivery partner" description="For partners onboarded offline. The partner signs in to the Delivery Portal with their email and a temporary password, which are emailed to them and shown once after saving." />
      <Card bodyClassName="p-5 sm:p-6">
        <PartnerForm
          key={formKey}
          mode="create"
          initial={emptyPartner}
          saving={saving}
          errors={errors}
          submitLabel="Create partner and issue password"
          onSubmit={async (values) => {
            setSaving(true);
            setErrors({});
            try {
              setCreated(await deliveryPartnersApi.create(bodyOf(values, "create")));
              window.scrollTo({ top: 0 });
            } catch (e) {
              setErrors(errorsFrom(e));
            } finally {
              setSaving(false);
            }
          }}
        />
      </Card>
    </>
  );
}
