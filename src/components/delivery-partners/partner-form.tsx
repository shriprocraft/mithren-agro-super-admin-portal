"use client";

import * as React from "react";
import { Field } from "@/components/admin/field";
import { InlineAlert } from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";
import type { PartnerCreateInput, ProvisionedPartnerDetail, VehicleType } from "@/lib/api/types";
import { PINCODE, PincodeInput } from "./partner-parts";

export const MOBILE = /^(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/;
const PASSWORD_RULE = "At least 10 characters, with letters and numbers.";

export interface PartnerFormValues {
  full_name: string;
  phone: string;
  email: string;
  vehicle_type: VehicleType | "";
  vehicle_number: string;
  driving_license_number: string;
  offline_id_note: string;
  pincodes: string[];
  autoPassword: boolean;
  password: string;
}

export const emptyPartner: PartnerFormValues = {
  full_name: "", phone: "", email: "", vehicle_type: "", vehicle_number: "", driving_license_number: "", offline_id_note: "",
  pincodes: [], autoPassword: true, password: "",
};

export function valuesOf(p: ProvisionedPartnerDetail): PartnerFormValues {
  return {
    full_name: p.full_name, phone: p.phone, email: p.email ?? "", vehicle_type: p.vehicle_type ?? "", vehicle_number: p.vehicle_number ?? "",
    driving_license_number: p.driving_license_number ?? "", offline_id_note: p.offline_id_note ?? "", pincodes: p.pincodes,
    autoPassword: true, password: "",
  };
}

/** The request body: blanks become null (or are left out on create), so optional details can be cleared. */
export function bodyOf(v: PartnerFormValues, mode: "create" | "edit"): PartnerCreateInput {
  const optional = (s: string) => (s.trim() ? s.trim() : null);
  const body: PartnerCreateInput = {
    full_name: v.full_name.trim(),
    phone: v.phone.trim(),
    pincodes: v.pincodes,
    email: v.email.trim().toLowerCase(),
    vehicle_type: v.vehicle_type || null,
    vehicle_number: optional(v.vehicle_number),
    driving_license_number: optional(v.driving_license_number),
    offline_id_note: optional(v.offline_id_note),
  };
  if (mode === "create" && !v.autoPassword) body.password = v.password;
  return body;
}

type Errors = Partial<Record<keyof PartnerFormValues | "form", string>>;

export function validate(v: PartnerFormValues, mode: "create" | "edit"): Errors {
  const e: Errors = {};
  if (v.full_name.trim().length < 2) e.full_name = "Enter the partner's full name.";
  if (!MOBILE.test(v.phone.trim())) e.phone = "Enter a 10-digit Indian mobile number.";
  if (!v.email.trim()) e.email = "Enter the partner's email: it is their Delivery Portal login ID.";
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email.trim())) e.email = "Enter a valid email address.";
  if (!v.pincodes.length) e.pincodes = "Add at least one serviceable pincode.";
  else if (v.pincodes.some((c) => !PINCODE.test(c))) e.pincodes = "Every pincode must have 6 digits.";
  if (mode === "create" && !v.autoPassword && !(v.password.length >= 10 && /[A-Za-z]/.test(v.password) && /\d/.test(v.password))) e.password = PASSWORD_RULE;
  return e;
}

/** Maps an API refusal onto the fields it names (validation fields, or phone_taken / email_taken). */
export function errorsFrom(error: unknown): Errors {
  if (!(error instanceof ApiError)) return { form: "The partner couldn't be saved. Try again." };
  if (error.code === "phone_taken") return { phone: error.message };
  if (error.code === "email_taken") return { email: error.message };
  const out: Errors = {};
  for (const [key, problem] of Object.entries(error.fields)) {
    const name = key.split(".").pop() as keyof PartnerFormValues;
    out[name] = problem;
  }
  if (!Object.keys(out).length) out.form = error.message;
  return out;
}

export function PartnerForm({ mode, initial, saving, errors, onSubmit, onCancel, submitLabel }: {
  mode: "create" | "edit";
  initial: PartnerFormValues;
  saving: boolean;
  errors: Errors;
  onSubmit: (values: PartnerFormValues) => void;
  onCancel?: () => void;
  submitLabel: string;
}) {
  const [v, setV] = React.useState(initial);
  const [local, setLocal] = React.useState<Errors>({});
  const shown = { ...errors, ...local };
  const set = <K extends keyof PartnerFormValues>(key: K, value: PartnerFormValues[K]) => {
    setV((old) => ({ ...old, [key]: value }));
    setLocal((old) => ({ ...old, [key]: undefined, form: undefined }));
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const problems = validate(v, mode);
    setLocal(problems);
    if (Object.keys(problems).length) return;
    onSubmit(v);
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      {shown.form && <InlineAlert tone="danger" title="Not saved">{shown.form}</InlineAlert>}
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold text-foreground">Partner and login</legend>
        <Field label="Full name" required error={shown.full_name}>
          <Input value={v.full_name} onChange={(e) => set("full_name", e.target.value)} maxLength={80} autoComplete="off" />
        </Field>
        <Field label="Email (Delivery Portal login ID)" required error={shown.email} hint="The partner signs in with this email, and the login details are emailed here.">
          <Input type="email" value={v.email} onChange={(e) => set("email", e.target.value)} maxLength={254} autoComplete="off" placeholder="rider@example.com" />
        </Field>
        <Field label="Mobile number" required error={shown.phone} hint="For contacting the partner; it must be unique.">
          <Input value={v.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" maxLength={20} placeholder="98765 43210" autoComplete="off" />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold text-foreground">Vehicle and ID (optional, collected offline)</legend>
        <Field label="Vehicle type" error={shown.vehicle_type}>
          <NativeSelect value={v.vehicle_type} onChange={(e) => set("vehicle_type", e.target.value as VehicleType | "")}>
            <option value="">Not provided</option>
            <option value="bike">Bike</option>
            <option value="scooter">Scooter</option>
            <option value="ev">Electric vehicle</option>
          </NativeSelect>
        </Field>
        <Field label="Vehicle registration number" error={shown.vehicle_number} hint="e.g. TN33AB1234">
          <Input value={v.vehicle_number} onChange={(e) => set("vehicle_number", e.target.value)} maxLength={20} autoComplete="off" />
        </Field>
        <Field label="Driving licence number" error={shown.driving_license_number} hint="e.g. TN3320190001234">
          <Input value={v.driving_license_number} onChange={(e) => set("driving_license_number", e.target.value)} maxLength={30} autoComplete="off" />
        </Field>
        <Field label="Offline ID / licence note" error={shown.offline_id_note} hint="A reference to the ID you checked, e.g. “Aadhaar seen in person, last 4 digits 4321”. Don't enter a full Aadhaar number.">
          <Textarea value={v.offline_id_note} onChange={(e) => set("offline_id_note", e.target.value)} maxLength={200} rows={2} />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="mb-3 text-sm font-semibold text-foreground">Coverage</legend>
        <Field label="Serviceable pincodes" required error={shown.pincodes} hint="Type or paste 6-digit pincodes separated by commas or spaces, then press Enter.">
          {(props) => <PincodeInput id={props.id} describedBy={props["aria-describedby"]} invalid={Boolean(shown.pincodes)} value={v.pincodes} onChange={(next) => set("pincodes", next)} />}
        </Field>
      </fieldset>

      {mode === "create" && (
        <fieldset className="grid gap-3">
          <legend className="mb-3 text-sm font-semibold text-foreground">Password</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="password-mode" checked={v.autoPassword} onChange={() => set("autoPassword", true)} className="size-4 accent-primary" />
            Generate a strong temporary password (recommended)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="password-mode" checked={!v.autoPassword} onChange={() => set("autoPassword", false)} className="size-4 accent-primary" />
            Set the password myself
          </label>
          {!v.autoPassword && (
            <Field label="Temporary password" required error={shown.password} hint={PASSWORD_RULE}>
              <Input type="text" value={v.password} onChange={(e) => set("password", e.target.value)} maxLength={128} autoComplete="new-password" spellCheck={false} className="font-mono" />
            </Field>
          )}
          <p className="text-xs text-muted-foreground">The login details are emailed to the partner and shown once after saving, in case the email doesn&apos;t arrive. Only a secure hash of the password is stored.</p>
        </fieldset>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={saving}>{submitLabel}</Button>
        {onCancel && (
          <Button variant="outline" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
