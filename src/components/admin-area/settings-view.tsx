"use client";

import * as React from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { ApiView } from "@/components/admin/api-state";
import { Field } from "@/components/admin/field";
import { Card, EmptyState, InlineAlert, NeedsClarification, PageHeader } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { BrandLogo } from "@/components/shell/brand-logo";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/controls";
import { Input } from "@/components/ui/input";
import { designTokens } from "@/config/design-tokens";
import { settingsApi } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { ContactInput, Settings } from "@/lib/api/types";
import { resetDemoData } from "@/lib/store/demo-store";

export function SettingsView() {
  const { attempt, act, confirm, confirmDialog } = useAdmin();
  const settings = useApi(() => settingsApi.get(), []);

  const toggle = (group: "payment_options" | "feature_toggles", id: string, label: string, enabled: boolean) =>
    enabled
      ? act(() => settingsApi.toggle(group, id, enabled), `${label} switched on.`, settings.reload)
      : confirm({
          title: `Switch off ${label}?`,
          description: "The choice is saved as a new settings version. Checkout and the storefront don't read these settings yet, so nothing changes for customers.",
          confirmLabel: "Switch off",
          tone: "danger",
          onConfirm: () => attempt(() => settingsApi.toggle(group, id, enabled), `${label} switched off.`, settings.reload),
        });

  const reset = () =>
    confirm({
      title: "Reset the investment demo data?",
      description: "The investment module is still a demo stored in this browser. Every change made to it here is discarded and its original demo records are restored. Live marketplace data is not affected.",
      confirmLabel: "Reset investment demo data",
      tone: "danger",
      onConfirm: () => {
        resetDemoData();
        return { ok: true, message: "Investment demo data reset to its original state." };
      },
    });

  return (
    <>
      <PageHeader title="Settings" description="Branding, contact details, payment options and feature toggles. Every save is kept as a new version." />
      <ApiView state={settings} label="Loading settings…">
        {(s) => (
          <>
            {!s.enforced && (
              <InlineAlert tone="info" title="Recorded only" className="mb-5">
                Nothing reads these settings yet: switching an option off records the choice but doesn&apos;t change checkout or the storefront.
              </InlineAlert>
            )}
            <div className="grid gap-6 xl:grid-cols-2">
              <Card title="Branding and contact" className="xl:row-span-2">
                <SettingsForm key={JSON.stringify([s.versions.branding, s.versions.contact])} settings={s} onSaved={settings.reload} />
              </Card>

              <Card title="Currency and timezone">
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-soft px-4 py-3">
                    <dt className="text-xs text-muted-foreground">Currency</dt>
                    <dd className="font-semibold">{s.currency} (₹)</dd>
                  </div>
                  <div className="rounded-xl bg-soft px-4 py-3">
                    <dt className="text-xs text-muted-foreground">Timezone</dt>
                    <dd className="font-semibold">{s.timezone} (IST)</dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">Fixed: other currencies or timezones are not supported.</p>
              </Card>

              <Card title="Payment options" description={`Methods offered at checkout · version ${s.versions.payment_options ?? 0}`}>
                <ToggleList items={s.payment_options} onToggle={(id, label, v) => toggle("payment_options", id, label, v)} />
              </Card>

              <Card title="Feature toggles" description={`Version ${s.versions.feature_toggles ?? 0}`}>
                <ToggleList items={s.feature_toggles} onToggle={(id, label, v) => toggle("feature_toggles", id, label, v)} />
              </Card>

              <Card title="Shipping rules, taxes and policies">
                <div className="grid gap-3">
                  <NeedsClarification refId="Q-SHIPPING">Shipping rules beyond per-zone fees and minimum order values are not specified. Zones are managed on the <Link href="/admin/delivery" className="font-medium text-primary underline">Delivery</Link> page.</NeedsClarification>
                  <NeedsClarification refId="Q-TAX">Tax rates, GST registration details and tax-inclusive pricing are not specified, so no tax settings are offered.</NeedsClarification>
                  <InlineAlert tone="info">Policy pages are edited under <Link href="/admin/content" className="font-medium text-primary underline">Content → Policy pages</Link>.</InlineAlert>
                </div>
              </Card>

              <Card title="Notifications">
                <EmptyState title="No notification provider" description="Email, SMS, WhatsApp and push templates and delivery logs aren't available yet (Q-NOTIFICATIONS)." />
              </Card>

              <Card title="Investment rules" description="Plan terms, eligibility, allocation, lifecycle, returns, payouts, applications, documents and alerts.">
                <p className="mb-3 text-sm text-muted-foreground">The investment module is still a browser demo (Phase 4). Its rules are recorded only after Mithren Agro approves them.</p>
                <Link href="/admin/investments/settings" className="font-medium text-primary underline">Open investment rules &amp; settings</Link>
              </Card>

              <Card title="Investment demo data" description="Restore the investment module's original demo records.">
                <p className="mb-3 text-sm text-muted-foreground">Investment demo changes are kept in this browser&apos;s local storage until you reset them or clear site data.</p>
                <Button variant="destructive" onClick={reset}>
                  <RotateCcw aria-hidden="true" />
                  Reset investment demo data
                </Button>
              </Card>
            </div>
          </>
        )}
      </ApiView>
      {confirmDialog}
    </>
  );
}

function SettingsForm({ settings, onSaved }: { settings: Settings; onSaved: () => void }) {
  const { toast } = useAdmin();
  const [form, setForm] = React.useState({
    marketplaceName: settings.branding.marketplace_name,
    tagline: settings.branding.tagline,
    supportEmail: settings.contact.support_email ?? "",
    supportPhone: settings.contact.support_phone ?? "",
  });
  const [errors, setErrors] = React.useState<Partial<Record<keyof typeof form, string>>>({});
  const [failure, setFailure] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFailure(null);
    const contactGiven = Boolean(form.supportEmail.trim() || form.supportPhone.trim());
    const next = {
      marketplaceName: form.marketplaceName.trim() ? undefined : "Marketplace name is required.",
      supportEmail: !contactGiven || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.supportEmail.trim()) ? undefined : "Enter a valid email address.",
      supportPhone: !contactGiven || /^\+?[0-9][0-9\s-]{7,16}$/.test(form.supportPhone.trim()) ? undefined : "Enter a valid phone number.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    const body: { branding?: { marketplace_name: string; tagline: string }; contact?: ContactInput } = {};
    const branding = { marketplace_name: form.marketplaceName.trim(), tagline: form.tagline.trim() };
    if (branding.marketplace_name !== settings.branding.marketplace_name || branding.tagline !== settings.branding.tagline) body.branding = branding;
    if (contactGiven && (form.supportEmail.trim().toLowerCase() !== settings.contact.support_email || form.supportPhone.trim() !== settings.contact.support_phone)) {
      body.contact = { support_email: form.supportEmail.trim(), support_phone: form.supportPhone.trim(), address: settings.contact.address, hours: settings.contact.hours };
    }
    if (!body.branding && !body.contact) {
      toast.info("Nothing changed.");
      return;
    }
    setSaving(true);
    try {
      await settingsApi.update(body);
      toast.success("Settings saved as a new version.");
      onSaved();
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="grid gap-4">
      <div className="flex items-center gap-4 rounded-2xl border border-border bg-white p-4">
        <BrandLogo className="w-32" />
        <p className="min-w-0 text-xs break-words text-muted-foreground">The Mithren Agro logo is part of the apps; replacing it isn&apos;t available here.</p>
      </div>
      <dl className="flex flex-wrap gap-2 text-xs" aria-label="Brand colours">
        {(["primary", "primaryHover", "accentGreen", "gold", "textPrimary"] as const).map((k) => (
          <div key={k} className="flex items-center gap-1.5 rounded-full border border-border px-2 py-1">
            <span className="size-3.5 rounded-full ring-1 ring-border" style={{ background: designTokens.colors[k] }} aria-hidden="true" />
            <dt className="sr-only">{k}</dt>
            <dd className="font-mono">{designTokens.colors[k]}</dd>
          </div>
        ))}
      </dl>
      {failure && <InlineAlert tone="danger" title="Not saved">{failure}</InlineAlert>}
      <Field label="Marketplace name" required error={errors.marketplaceName}>
        <Input value={form.marketplaceName} onChange={set("marketplaceName")} placeholder="e.g. Mithren Agro" maxLength={60} />
      </Field>
      <Field label="Tagline">
        <Input value={form.tagline} onChange={set("tagline")} placeholder="A short line shown under the name" maxLength={160} />
      </Field>
      <Field label="Support email" error={errors.supportEmail} hint="Email and phone are saved together.">
        <Input type="email" value={form.supportEmail} onChange={set("supportEmail")} placeholder="support@yourdomain.com" autoComplete="email" />
      </Field>
      <Field label="Support phone" error={errors.supportPhone}>
        <Input type="tel" value={form.supportPhone} onChange={set("supportPhone")} placeholder="+91 98765 43210" autoComplete="tel" />
      </Field>
      <p className="text-xs text-muted-foreground">
        Versions: branding {settings.versions.branding ?? 0} · contact {settings.versions.contact ?? 0}. The address and opening hours are on <Link href="/admin/content" className="text-primary underline">Content</Link>.
      </p>
      <Button type="submit" className="justify-self-start" loading={saving}>
        Save settings
      </Button>
    </form>
  );
}

function ToggleList({ items, onToggle }: { items: { id: string; label: string; description: string | null; enabled: boolean }[]; onToggle: (id: string, label: string, enabled: boolean) => void }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
          <div>
            <p id={`${item.id}-label`} className="text-sm font-medium">{item.label}</p>
            {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
          </div>
          <Switch checked={item.enabled} onCheckedChange={(v) => onToggle(item.id, item.label, v)} aria-labelledby={`${item.id}-label`} />
        </li>
      ))}
    </ul>
  );
}
