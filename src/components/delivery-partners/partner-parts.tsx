"use client";

import * as React from "react";
import { Check, Copy, KeyRound, X } from "lucide-react";
import { Badge, InlineAlert } from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import type { PartnerCredentials } from "@/lib/api/types";

export const PINCODE = /^[1-9][0-9]{5}$/;

/** Splits typed or pasted text ("641010, 641001 641002") into pincodes. */
export function splitPincodes(text: string): string[] {
  return text.split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean);
}

/**
 * Chip input for 6-digit pincodes. Type or paste several separated by commas or spaces; Enter, comma or
 * leaving the field adds them. Invalid entries stay in the box with a message instead of being dropped.
 */
export function PincodeInput({ id, value, onChange, invalid, describedBy }: {
  id?: string;
  value: string[];
  onChange: (next: string[]) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [draft, setDraft] = React.useState("");
  const [problem, setProblem] = React.useState<string | null>(null);

  const commit = (text: string) => {
    const parts = splitPincodes(text);
    if (!parts.length) return;
    const bad = parts.filter((p) => !PINCODE.test(p));
    const good = parts.filter((p) => PINCODE.test(p) && !value.includes(p));
    if (good.length) onChange([...value, ...[...new Set(good)]]);
    setDraft(bad.join(", "));
    setProblem(bad.length ? `${bad.join(", ")} ${bad.length === 1 ? "isn't a" : "aren't"} 6-digit pincode${bad.length === 1 ? "" : "s"}.` : null);
  };

  return (
    <div>
      <div className={`flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border bg-card px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring ${invalid || problem ? "border-destructive" : "border-input"}`}>
        {value.map((code) => (
          <span key={code} className="inline-flex items-center gap-1 rounded-full bg-secondary py-0.5 pr-1 pl-2.5 font-mono text-sm text-secondary-foreground">
            {code}
            <button type="button" onClick={() => onChange(value.filter((c) => c !== code))} className="grid size-5 place-items-center rounded-full hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" aria-label={`Remove pincode ${code}`}>
              <X className="size-3" aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          inputMode="numeric"
          autoComplete="off"
          aria-describedby={[describedBy, problem ? `${id}-problem` : null].filter(Boolean).join(" ") || undefined}
          aria-invalid={invalid || Boolean(problem) || undefined}
          placeholder={value.length ? "Add another" : "e.g. 641010, 641001"}
          className="min-w-32 flex-1 bg-transparent px-1 py-1 text-sm outline-none"
          onChange={(e) => {
            setProblem(null);
            const next = e.target.value;
            if (/[\s,;]$/.test(next)) commit(next);
            else setDraft(next);
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text");
            if (splitPincodes(text).length > 1) {
              e.preventDefault();
              commit(`${draft} ${text}`);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit(draft);
            } else if (e.key === "Backspace" && !draft && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
          onBlur={() => commit(draft)}
        />
      </div>
      {problem && (
        <p id={`${id}-problem`} className="mt-1.5 text-[13px] text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}

export function PincodeBadges({ codes, max = 6 }: { codes: string[]; max?: number }) {
  if (!codes.length) return <span className="text-sm text-muted-foreground italic">No pincodes</span>;
  const shown = codes.slice(0, max);
  return (
    <span className="flex flex-wrap gap-1">
      {shown.map((c) => (
        <span key={c} className="rounded-md bg-secondary px-1.5 py-0.5 font-mono text-xs text-secondary-foreground">
          {c}
        </span>
      ))}
      {codes.length > max && <Badge tone="neutral" icon={false}>+{codes.length - max} more</Badge>}
    </span>
  );
}

/** The text pasted into WhatsApp or SMS for the partner. */
export function credentialsMessage(name: string, c: PartnerCredentials): string {
  return [
    `Hello ${name}, your Mithren Agro Delivery Portal account is ready.`,
    c.portal_url ? `Sign in at: ${c.portal_url}` : null,
    `Login ID (email): ${c.login_id}`,
    `Temporary password: ${c.password}`,
    "Please change this password after you sign in, and don't share it with anyone.",
  ].filter(Boolean).join("\n");
}

/**
 * One-time credential handoff. The API never returns this password again, so the card says so and offers
 * a ready-to-send message. Closing it is the Super Admin's confirmation that it was passed on.
 */
export function CredentialCard({ name, credentials, title, onDone, doneLabel = "Done — I've shared it" }: {
  name: string;
  credentials: PartnerCredentials;
  title: string;
  onDone?: () => void;
  doneLabel?: string;
}) {
  const [copied, setCopied] = React.useState<"all" | "password" | null>(null);
  const portal = credentials.portal_url ?? process.env.NEXT_PUBLIC_DELIVERY_PORTAL_URL ?? null;
  const full = { ...credentials, portal_url: portal };
  const copy = async (what: "all" | "password") => {
    try {
      await navigator.clipboard.writeText(what === "all" ? credentialsMessage(name, full) : credentials.password);
      setCopied(what);
      window.setTimeout(() => setCopied(null), 2500);
    } catch {
      setCopied(null);
    }
  };
  return (
    <section aria-labelledby="credential-card-title" className="rounded-2xl border-2 border-primary/40 bg-secondary/40 p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
          <KeyRound className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="credential-card-title" className="text-lg font-semibold text-foreground">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {credentials.email_delivery_status === "sent"
              ? `Emailed to ${credentials.login_id}. You can also share them offline (WhatsApp, SMS or a call).`
              : `Share these with ${name} offline (WhatsApp, SMS or a call).`}
          </p>
        </div>
      </div>
      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="min-w-0 rounded-xl bg-card p-3">
          <dt className="text-xs font-medium text-muted-foreground">Delivery Portal</dt>
          <dd className="mt-1 text-sm break-all">{portal ?? <span className="text-muted-foreground italic">Address not set (DELIVERY_PORTAL_URL)</span>}</dd>
        </div>
        <div className="min-w-0 rounded-xl bg-card p-3">
          <dt className="text-xs font-medium text-muted-foreground">Login ID (email)</dt>
          <dd className="mt-1 font-mono text-base break-all select-all">{credentials.login_id}</dd>
        </div>
        <div className="min-w-0 rounded-xl bg-card p-3">
          <dt className="text-xs font-medium text-muted-foreground">Temporary password</dt>
          <dd className="mt-1 font-mono text-lg font-semibold tracking-wide break-all select-all" data-testid="temporary-password">{credentials.password}</dd>
        </div>
      </dl>
      {credentials.email_delivery_status === "sent" ? (
        <InlineAlert tone="success" title="Login details emailed" className="mt-4">
          They were sent to {credentials.login_id}. If the email doesn&apos;t arrive, copy them below.
        </InlineAlert>
      ) : (
        <InlineAlert tone="danger" title="The login details email wasn't sent" className="mt-4">
          {credentials.email_delivery_error === "not_configured"
            ? "Email isn't set up on the server (EMAIL_PROVIDER), so share these details yourself."
            : "The email couldn't be delivered. The account is saved: share these details yourself."}
        </InlineAlert>
      )}
      <InlineAlert tone="warning" title="This password won't be shown again" className="mt-4">
        Only a secure hash is stored. If it&apos;s lost, reset the password to issue a new one. The partner is asked to change it after signing in.
      </InlineAlert>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => void copy("all")}>
          {copied === "all" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied === "all" ? "Copied" : "Copy credentials"}
        </Button>
        <Button variant="outline" onClick={() => void copy("password")}>
          {copied === "password" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied === "password" ? "Copied" : "Copy password only"}
        </Button>
        {onDone && (
          <Button variant="ghost" onClick={onDone}>
            {doneLabel}
          </Button>
        )}
      </div>
      <p className="sr-only" aria-live="polite">{copied ? "Copied to the clipboard" : ""}</p>
    </section>
  );
}
