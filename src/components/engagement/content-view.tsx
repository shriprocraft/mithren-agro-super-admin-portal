"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { ApiView, RecordedOnlyNotice } from "@/components/admin/api-state";
import { Field } from "@/components/admin/field";
import { Card, EmptyState, InlineAlert, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { Button } from "@/components/ui/button";
import { Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { contentApi } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { Announcement, Contact, Content, Faq, HomepageSection, Policy, StorefrontText } from "@/lib/api/types";
import { istDay, liveScheduleState } from "@/lib/dates";
import { formatDate, formatDateTime } from "@/lib/format";

/**
 * The storefront's pages, by the address the Customer App shows them at (GET /site-content/pages/{slug}),
 * offered when they don't exist yet. Until a page is published, the Customer App keeps showing its own
 * built-in text, so nothing goes blank. Their wording is always the admin's.
 */
const STARTER_POLICIES = [
  { slug: "about-us", title: "About Us" },
  { slug: "privacy-policy", title: "Privacy Policy" },
  { slug: "terms-and-conditions", title: "Terms and Conditions" },
  { slug: "cancellation-refund-policy", title: "Cancellation and Refund Policy" },
  { slug: "shipping-policy", title: "Shipping Policy" },
  { slug: "return-policy", title: "Return Policy" },
];

interface TabProps {
  content: Content;
  reload: () => void;
}

export function ContentView() {
  const content = useApi(() => contentApi.get(), []);
  return (
    <>
      <PageHeader title="Content" description="Site pages, FAQs, contact details, storefront text and announcements for the storefront." />
      <InlineAlert tone="info" title="Live on the storefront within about a minute" className="mb-3">
        Published site pages, FAQs (in this order), contact details, storefront text and running announcements show on the Customer App. Anything left blank or unpublished shows the storefront&apos;s built-in text.
      </InlineAlert>
      <RecordedOnlyNotice>Homepage sections are saved but the storefront doesn&apos;t read them yet (Q-CMS).</RecordedOnlyNotice>
      <ApiView state={content} label="Loading content…">
        {(data) => (
          <Tabs defaultValue="homepage">
            <TabsList aria-label="Content sections">
              <TabsTrigger value="homepage">Homepage</TabsTrigger>
              <TabsTrigger value="policies">Site pages</TabsTrigger>
              <TabsTrigger value="faqs">FAQs</TabsTrigger>
              <TabsTrigger value="contact">Contact details</TabsTrigger>
              <TabsTrigger value="text">Storefront text</TabsTrigger>
              <TabsTrigger value="announcements">Announcements</TabsTrigger>
            </TabsList>
            <TabsContent value="homepage"><HomepageTab content={data} reload={content.reload} /></TabsContent>
            <TabsContent value="policies"><PoliciesTab content={data} reload={content.reload} /></TabsContent>
            <TabsContent value="faqs"><FaqTab content={data} reload={content.reload} /></TabsContent>
            <TabsContent value="contact"><ContactTab key={JSON.stringify(data.contact)} contact={data.contact} reload={content.reload} /></TabsContent>
            <TabsContent value="text"><StorefrontTextTab key={JSON.stringify(data.storefront_text)} text={data.storefront_text} reload={content.reload} /></TabsContent>
            <TabsContent value="announcements"><AnnouncementsTab content={data} reload={content.reload} /></TabsContent>
          </Tabs>
        )}
      </ApiView>
    </>
  );
}

function HomepageTab({ content, reload }: TabProps) {
  const { act, toast } = useAdmin();
  const [editing, setEditing] = React.useState<HomepageSection | "new" | null>(null);
  const sections = [...content.homepage_sections].sort((a, b) => a.position - b.position);
  return (
    <Card title="Homepage sections" description="Order and visibility of storefront homepage sections." actions={<Button onClick={() => setEditing("new")}><Plus aria-hidden="true" />Add section</Button>}>
      {sections.length ? (
        <ol className="divide-y divide-border rounded-xl border border-border">
          {sections.map((s, i) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="grid size-7 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.title}</p>
                <p className="text-xs text-muted-foreground">{s.description}</p>
              </div>
              <div className="flex items-center gap-1">
                <Button size="icon-sm" variant="ghost" disabled={i === 0} onClick={() => act(() => contentApi.moveSection(s.id, "up"), `${s.title} moved up.`, reload)} aria-label={`Move ${s.title} up`}><ArrowUp /></Button>
                <Button size="icon-sm" variant="ghost" disabled={i === sections.length - 1} onClick={() => act(() => contentApi.moveSection(s.id, "down"), `${s.title} moved down.`, reload)} aria-label={`Move ${s.title} down`}><ArrowDown /></Button>
                <Button size="icon-sm" variant="ghost" onClick={() => setEditing(s)} aria-label={`Edit ${s.title}`}><Pencil /></Button>
                <Switch className="ml-2" checked={s.enabled} onCheckedChange={(v) => act(() => contentApi.updateSection(s.id, { enabled: v }), `${s.title} ${v ? "shown" : "hidden"}.`, reload)} aria-label={`Show ${s.title}`} />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState title="No homepage sections yet" description="Add the sections the storefront homepage should show, in order." />
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null && (
          <SimpleForm
            title={editing === "new" ? "Add a homepage section" : `Edit ${editing.title}`}
            description={editing === "new" ? "Added at the end; move it into place afterwards." : undefined}
            fields={[
              { key: "title", label: "Title", required: true, max: 120, initial: editing === "new" ? "" : editing.title },
              { key: "description", label: "Description", max: 500, initial: editing === "new" ? "" : editing.description, multiline: true },
            ]}
            onCancel={() => setEditing(null)}
            onSave={async (v) => {
              try {
                if (editing === "new") await contentApi.createSection({ title: v.title ?? "", description: v.description ?? "" });
                else await contentApi.updateSection(editing.id, { title: v.title ?? "", description: v.description ?? "" });
                toast.success("Homepage section saved.");
                setEditing(null);
                reload();
                return null;
              } catch (error) {
                return errorMessage(error);
              }
            }}
          />
        )}
      </Dialog>
    </Card>
  );
}

function PoliciesTab({ content, reload }: TabProps) {
  const { toast } = useAdmin();
  const [editing, setEditing] = React.useState<{ slug: string; title: string; policy: Policy | null } | null>(null);
  const [customSlug, setCustomSlug] = React.useState("");
  const missing = STARTER_POLICIES.filter((s) => !content.policies.some((p) => p.slug === s.slug));
  return (
    <Card title="Site pages" description="About Us and the policy pages on the storefront. Every save is kept as a new version; the latest published one is live within a minute. Unpublished pages show the storefront's built-in text.">
      {content.policies.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {content.policies.map((p) => (
            <li key={p.slug} className="rounded-2xl border border-border p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">{p.title}</p>
                <StatusBadge domain="apiPolicy" value={p.state} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">/{p.slug} · version {p.version} · {formatDateTime(p.updated_at)}{p.updated_by ? ` by ${p.updated_by}` : ""}</p>
              <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{p.body}</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setEditing({ slug: p.slug, title: p.title, policy: p })}>
                <Pencil aria-hidden="true" />
                Edit &amp; preview<span className="sr-only"> {p.title}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No policy pages yet" description="Start one below." />
      )}
      <div className="mt-5 flex flex-wrap items-end gap-2">
        {missing.map((s) => (
          <Button key={s.slug} size="sm" variant="secondary" onClick={() => setEditing({ ...s, policy: null })}>
            <Plus aria-hidden="true" />
            {s.title}
          </Button>
        ))}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const slug = customSlug.trim().toLowerCase();
            if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return toast.error("Use lowercase letters, digits and single hyphens for the page address, e.g. cancellation-policy.");
            setEditing({ slug, title: "", policy: content.policies.find((p) => p.slug === slug) ?? null });
            setCustomSlug("");
          }}
        >
          <Field label="Other page address" className="w-56">
            <Input value={customSlug} onChange={(e) => setCustomSlug(e.target.value)} maxLength={60} placeholder="e.g. cancellation-policy" />
          </Field>
          <Button type="submit" size="sm" variant="outline">Start page</Button>
        </form>
      </div>
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <PolicyEditor
            key={editing.slug}
            slug={editing.slug}
            initialTitle={editing.policy?.title ?? editing.title}
            initialBody={editing.policy?.body ?? ""}
            state={editing.policy?.state ?? null}
            onCancel={() => setEditing(null)}
            onSave={async (title, body, publish) => {
              try {
                const saved = await contentApi.savePolicy(editing.slug, { title, body, publish });
                toast.success(`${saved.title} saved as ${saved.state === "published" ? "published" : "a draft"} (version ${saved.version}).`);
                setEditing(null);
                reload();
                return null;
              } catch (error) {
                return errorMessage(error);
              }
            }}
          />
        )}
      </Dialog>
    </Card>
  );
}

function PolicyEditor({ slug, initialTitle, initialBody, state, onSave, onCancel }: { slug: string; initialTitle: string; initialBody: string; state: Policy["state"] | null; onSave: (title: string, body: string, publish: boolean) => Promise<string | null>; onCancel: () => void }) {
  const [title, setTitle] = React.useState(initialTitle);
  const [body, setBody] = React.useState(initialBody);
  const [preview, setPreview] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const submit = async (publish: boolean) => {
    if (saving) return;
    if (!title.trim() || !body.trim()) return setError("Title and body text are required.");
    setSaving(true);
    setError(await onSave(title.trim(), body.trim(), publish));
    setSaving(false);
  };
  return (
    <DialogContent className="max-w-3xl">
      <DialogHeader>
        <DialogTitle>{state ? "Edit policy page" : "New policy page"}</DialogTitle>
        <DialogDescription>/{slug} · plain text; blank lines separate paragraphs. {state ? `Current state: ${state === "draft" ? "Draft" : "Published"}.` : ""}</DialogDescription>
      </DialogHeader>
      <div className="flex gap-2">
        <Button size="sm" variant={preview ? "outline" : "secondary"} onClick={() => setPreview(false)} aria-pressed={!preview}><Pencil aria-hidden="true" />Edit</Button>
        <Button size="sm" variant={preview ? "secondary" : "outline"} onClick={() => setPreview(true)} aria-pressed={preview}><Eye aria-hidden="true" />Preview</Button>
      </div>
      {preview ? (
        <article className="max-h-[50vh] overflow-y-auto rounded-2xl border border-border bg-white px-5 py-4" aria-label="Preview">
          <p className="mb-2 text-xs font-medium text-info">Preview (not saved)</p>
          <h2 className="text-xl font-semibold">{title || "Untitled"}</h2>
          {body.split(/\n{2,}/).map((para, i) => <p key={i} className="mt-3 text-sm leading-[1.7] whitespace-pre-wrap text-foreground">{para}</p>)}
        </article>
      ) : (
        <div className="grid gap-4">
          <Field label="Title" required>
            <Input value={title} onChange={(e) => { setTitle(e.target.value); setError(null); }} maxLength={120} placeholder="e.g. Shipping Policy" />
          </Field>
          <Field label="Body" required>
            <Textarea value={body} onChange={(e) => { setBody(e.target.value); setError(null); }} className="min-h-56" maxLength={50000} placeholder="Write the policy text. Leave a blank line between paragraphs." />
          </Field>
        </div>
      )}
      {error && <InlineAlert tone="danger" title="Not saved">{error}</InlineAlert>}
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button variant="secondary" onClick={() => submit(false)} disabled={saving}>Save draft</Button>
        <Button onClick={() => submit(true)} loading={saving}>Publish</Button>
      </DialogFooter>
    </DialogContent>
  );
}

function FaqTab({ content, reload }: TabProps) {
  const { act, attempt, toast, confirm, confirmDialog } = useAdmin();
  const [editing, setEditing] = React.useState<Faq | "new" | null>(null);
  const faqs = [...content.faqs].sort((a, b) => a.position - b.position);
  return (
    <Card title="FAQs" description="Shown on the storefront's Help & support page in this order." actions={<Button onClick={() => setEditing("new")}><Plus aria-hidden="true" />Add FAQ</Button>}>
      {content.faqs.length ? (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {faqs.map((f, i) => (
            <li key={f.id} className="flex items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{f.question}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{f.answer}</p>
              </div>
              <Button size="icon-sm" variant="ghost" disabled={i === 0} onClick={() => act(() => contentApi.moveFaq(f.id, "up"), "FAQ moved up.", reload)} aria-label={`Move FAQ up: ${f.question}`}><ArrowUp /></Button>
              <Button size="icon-sm" variant="ghost" disabled={i === faqs.length - 1} onClick={() => act(() => contentApi.moveFaq(f.id, "down"), "FAQ moved down.", reload)} aria-label={`Move FAQ down: ${f.question}`}><ArrowDown /></Button>
              <Button size="icon-sm" variant="ghost" onClick={() => setEditing(f)} aria-label={`Edit FAQ: ${f.question}`}><Pencil /></Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Remove FAQ: ${f.question}`}
                onClick={() => confirm({ title: "Remove this FAQ?", description: `${f.question} The audit log keeps its text.`, confirmLabel: "Remove FAQ", tone: "danger", onConfirm: () => attempt(() => contentApi.deleteFaq(f.id), "FAQ removed.", reload) })}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No FAQs" description="Add the first question." />
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null && (
          <SimpleForm
            title={editing === "new" ? "Add FAQ" : "Edit FAQ"}
            fields={[
              { key: "question", label: "Question", required: true, max: 300, initial: editing === "new" ? "" : editing.question },
              { key: "answer", label: "Answer", required: true, max: 5000, initial: editing === "new" ? "" : editing.answer, multiline: true },
            ]}
            onCancel={() => setEditing(null)}
            onSave={async (v) => {
              try {
                if (editing === "new") await contentApi.createFaq({ question: v.question ?? "", answer: v.answer ?? "" });
                else await contentApi.updateFaq(editing.id, { question: v.question ?? "", answer: v.answer ?? "" });
                toast.success("FAQ saved.");
                setEditing(null);
                reload();
                return null;
              } catch (error) {
                return errorMessage(error);
              }
            }}
          />
        )}
      </Dialog>
      {confirmDialog}
    </Card>
  );
}

function ContactTab({ contact, reload }: { contact: Contact; reload: () => void }) {
  const { toast } = useAdmin();
  const [form, setForm] = React.useState({ email: contact.support_email ?? "", phone: contact.support_phone ?? "", whatsapp: contact.whatsapp ?? "", address: contact.address ?? "", hours: contact.hours ?? "" });
  const [errors, setErrors] = React.useState<Partial<Record<keyof typeof form, string>>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((er) => ({ ...er, [key]: undefined }));
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const next = {
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) ? undefined : "Enter a valid email address.",
      phone: /^\+?[0-9][0-9\s-]{7,16}$/.test(form.phone.trim()) ? undefined : "Enter a valid phone number, e.g. +91 90000 00000.",
      whatsapp: !form.whatsapp.trim() || /^[1-9][0-9]{9,14}$/.test(form.whatsapp.replace(/[\s()+-]/g, "")) ? undefined : "Enter the number with its country code, e.g. 91 98765 43210.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setSaving(true);
    try {
      await contentApi.saveContact({ support_email: form.email.trim(), support_phone: form.phone.trim(), whatsapp: form.whatsapp.trim() || null, address: form.address.trim() || null, hours: form.hours.trim() || null });
      toast.success("Contact details saved as a new version.");
      setFormError(null);
      reload();
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Card title="Contact details" description="Shown on the storefront's Contact us card. The contact platform setting (email and phone are also editable under Settings).">
      <form onSubmit={submit} noValidate className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <Field label="Support email" required error={errors.email}><Input type="email" value={form.email} onChange={set("email")} placeholder="support@yourdomain.com" /></Field>
        <Field label="Support phone" required error={errors.phone}><Input type="tel" value={form.phone} onChange={set("phone")} placeholder="+91 98765 43210" /></Field>
        <Field label="WhatsApp number" error={errors.whatsapp} hint="Optional. With country code; adds a Chat on WhatsApp button."><Input type="tel" value={form.whatsapp} onChange={set("whatsapp")} placeholder="91 98765 43210" /></Field>
        <Field label="Address" className="sm:col-span-2" hint="Optional."><Textarea value={form.address} onChange={set("address")} maxLength={300} className="min-h-16" placeholder="Street, area, city and PIN code" /></Field>
        <Field label="Support hours" className="sm:col-span-2" hint="Optional."><Input value={form.hours} onChange={set("hours")} maxLength={120} placeholder="e.g. Mon–Sat, 08:00–20:00 IST" /></Field>
        {formError && <div className="sm:col-span-2"><InlineAlert tone="danger" title="Not saved">{formError}</InlineAlert></div>}
        <div className="sm:col-span-2"><Button type="submit" loading={saving}>Save contact details</Button></div>
      </form>
    </Card>
  );
}

const TEXT_FIELDS: { key: keyof StorefrontText; label: string; max: number; hint: string; placeholder: string }[] = [
  { key: "announcement_bar", label: "Announcement strip", max: 160, hint: "The thin strip at the top of every page. A running announcement replaces it while it runs.", placeholder: "Produce, pantry staples, farm supplies and apparel from independent sellers." },
  { key: "footer_about", label: "Footer: About Mithren Agro", max: 400, hint: "The short paragraph under the logo in the footer.", placeholder: "A marketplace connecting farms, fresh produce and communities…" },
  { key: "support_intro", label: "Help & support: intro", max: 300, hint: "The line under the Help & support heading.", placeholder: "Answers about orders, tracking, addresses and your account." },
  { key: "contact_intro", label: "Help & support: Contact us text", max: 300, hint: "The text on the Contact us card, above the email address.", placeholder: "Can’t find your answer? Email our customer support team…" },
];

function StorefrontTextTab({ text, reload }: { text: StorefrontText; reload: () => void }) {
  const { toast } = useAdmin();
  const [form, setForm] = React.useState<Record<keyof StorefrontText, string>>(() => ({
    announcement_bar: text.announcement_bar ?? "",
    footer_about: text.footer_about ?? "",
    support_intro: text.support_intro ?? "",
    contact_intro: text.contact_intro ?? "",
  }));
  const [preview, setPreview] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const changed = TEXT_FIELDS.some((f) => form[f.key].trim() !== (text[f.key] ?? ""));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !changed) return;
    setSaving(true);
    try {
      await contentApi.saveStorefrontText({
        announcement_bar: form.announcement_bar.trim() || null,
        footer_about: form.footer_about.trim() || null,
        support_intro: form.support_intro.trim() || null,
        contact_intro: form.contact_intro.trim() || null,
      });
      toast.success("Storefront text saved. It shows on the storefront within about a minute.");
      setFailure(null);
      reload();
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Card title="Storefront text" description="Short texts on the Customer App. Leave a field blank to show the storefront's built-in text (shown greyed as the placeholder).">
      <div className="mb-4 flex gap-2">
        <Button size="sm" variant={preview ? "outline" : "secondary"} onClick={() => setPreview(false)} aria-pressed={!preview}><Pencil aria-hidden="true" />Edit</Button>
        <Button size="sm" variant={preview ? "secondary" : "outline"} onClick={() => setPreview(true)} aria-pressed={preview}><Eye aria-hidden="true" />Preview</Button>
      </div>
      {preview ? (
        <dl className="grid max-w-2xl gap-3 rounded-2xl border border-border bg-white px-5 py-4" aria-label="Preview">
          <p className="text-xs font-medium text-info">Preview (not saved)</p>
          {TEXT_FIELDS.map((f) => (
            <div key={f.key}>
              <dt className="text-xs font-medium text-muted-foreground">{f.label}</dt>
              <dd className="mt-0.5 text-sm">{form[f.key].trim() || <span className="text-muted-foreground italic">Built-in text: {f.placeholder}</span>}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <form id="storefront-text" onSubmit={submit} noValidate className="grid max-w-2xl gap-4">
          {TEXT_FIELDS.map((f) => (
            <Field key={f.key} label={f.label} hint={`${f.hint} ${form[f.key].trim().length}/${f.max}`}>
              <Textarea value={form[f.key]} onChange={(e) => { setForm((v) => ({ ...v, [f.key]: e.target.value })); setFailure(null); }} maxLength={f.max} className="min-h-16" placeholder={f.placeholder} />
            </Field>
          ))}
        </form>
      )}
      {failure && <div className="mt-4 max-w-2xl"><InlineAlert tone="danger" title="Not saved">{failure}</InlineAlert></div>}
      <div className="mt-4"><Button type="submit" form="storefront-text" loading={saving} disabled={!changed || preview}>Save storefront text</Button></div>
    </Card>
  );
}

function AnnouncementsTab({ content, reload }: TabProps) {
  const { act, toast } = useAdmin();
  const [editing, setEditing] = React.useState<Announcement | "new" | null>(null);
  return (
    <Card title="Announcements" description="Short dated messages. While one is enabled and running, it replaces the storefront's announcement strip." actions={<Button onClick={() => setEditing("new")}><Plus aria-hidden="true" />New announcement</Button>}>
      {content.announcements.length ? (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {content.announcements.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{a.message}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{formatDate(istDay(a.starts_at))} – {formatDate(istDay(a.ends_at))}</p>
              </div>
              <StatusBadge domain="schedule" value={liveScheduleState(a.starts_at, a.ends_at)} />
              <Switch checked={a.enabled} onCheckedChange={(v) => act(() => contentApi.updateAnnouncement(a.id, { enabled: v }), `Announcement ${v ? "enabled" : "disabled"}.`, reload)} aria-label={`Announcement enabled: ${a.message}`} />
              <Button size="icon-sm" variant="ghost" onClick={() => setEditing(a)} aria-label={`Edit announcement: ${a.message}`}><Pencil /></Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No announcements" description="Add a short message with its dates." />
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null && (
          <AnnouncementForm
            key={editing === "new" ? "new" : editing.id}
            item={editing === "new" ? null : editing}
            onCancel={() => setEditing(null)}
            onSave={async (input) => {
              try {
                if (editing === "new") await contentApi.createAnnouncement(input);
                else await contentApi.updateAnnouncement(editing.id, { message: input.message, starts_at: input.starts_at, ends_at: input.ends_at });
                toast.success("Announcement saved.");
                setEditing(null);
                reload();
                return null;
              } catch (error) {
                return errorMessage(error);
              }
            }}
          />
        )}
      </Dialog>
    </Card>
  );
}

function AnnouncementForm({ item, onSave, onCancel }: { item: Announcement | null; onSave: (input: Omit<Announcement, "id">) => Promise<string | null>; onCancel: () => void }) {
  const [message, setMessage] = React.useState(item?.message ?? "");
  const [from, setFrom] = React.useState(item ? istDay(item.starts_at) : "");
  const [to, setTo] = React.useState(item ? istDay(item.ends_at) : "");
  const [errors, setErrors] = React.useState<{ message?: string; dates?: string }>({});
  const [failure, setFailure] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const next = {
      message: !message.trim() ? "Message is required." : message.trim().length > 160 ? "Keep it to 160 characters or fewer." : undefined,
      dates: !from || !to ? "Choose start and end dates." : to < from ? "The end date must be on or after the start date." : undefined,
    };
    setErrors(next);
    if (next.message || next.dates) return;
    setSaving(true);
    setFailure(await onSave({ message: message.trim(), starts_at: `${from}T00:00:00+05:30`, ends_at: `${to}T23:59:59+05:30`, enabled: item?.enabled ?? false }));
    setSaving(false);
  };
  return (
    <DialogContent>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <DialogHeader>
          <DialogTitle>{item ? "Edit announcement" : "New announcement"}</DialogTitle>
          <DialogDescription>New announcements start disabled; switch them on from the list.</DialogDescription>
        </DialogHeader>
        {failure && <InlineAlert tone="danger" title="Not saved">{failure}</InlineAlert>}
        <Field label="Message" required error={errors.message} hint={`${message.trim().length}/160`}>
          <Textarea value={message} onChange={(e) => setMessage(e.target.value)} className="min-h-16" placeholder="e.g. Orders placed after 6 PM are delivered the next day." />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" required error={errors.dates} hint="IST day"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="Ends" required hint="Through the end of this day"><Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button type="submit" loading={saving}>Save announcement</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/** A small dialog form of text fields; `onSave` returns an error message or null. */
function SimpleForm({ title, description, fields, onSave, onCancel }: { title: string; description?: string; fields: { key: string; label: string; required?: boolean; max: number; initial: string; multiline?: boolean }[]; onSave: (values: Record<string, string>) => Promise<string | null>; onCancel: () => void }) {
  const [values, setValues] = React.useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, f.initial])));
  const [errors, setErrors] = React.useState<Record<string, string | undefined>>({});
  const [failure, setFailure] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const next = Object.fromEntries(fields.map((f) => [f.key, f.required && !(values[f.key] ?? "").trim() ? `${f.label} is required.` : undefined]));
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setSaving(true);
    setFailure(await onSave(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]))));
    setSaving(false);
  };
  return (
    <DialogContent>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {failure && <InlineAlert tone="danger" title="Not saved">{failure}</InlineAlert>}
        {fields.map((f) => (
          <Field key={f.key} label={f.label} required={f.required} error={errors[f.key]}>
            {f.multiline ? (
              <Textarea value={values[f.key]} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} maxLength={f.max} />
            ) : (
              <Input value={values[f.key]} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} maxLength={f.max} />
            )}
          </Field>
        ))}
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button type="submit" loading={saving}>Save</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

