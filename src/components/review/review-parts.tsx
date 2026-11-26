"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, FileText, ImageOff, RefreshCw } from "lucide-react";
import { Badge, Card, DetailList, InlineAlert, StatusBadge } from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { sellersApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import { ApiError, mediaUrl } from "@/lib/api/client";
import type { DocumentLink, SellerDocument } from "@/lib/api/types";
import { formatDate, formatDateTime, humanize } from "@/lib/format";

// Building blocks for the full-page seller and product reviews. Values are shown exactly as submitted
// (nothing masked); a missing value says "Not provided" so the reviewer sees what is absent.

export function NotProvided() {
  return <span className="text-muted-foreground italic">Not provided</span>;
}

/** A submitted value as text, or "Not provided" when it's missing or blank. */
export function show(value: unknown): React.ReactNode {
  if (value === null || value === undefined) return <NotProvided />;
  if (typeof value === "string") return value.trim() ? <span className="break-all whitespace-pre-wrap">{value}</span> : <NotProvided />;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.length ? value.map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join(", ") : <NotProvided />;
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (!entries.length) return <NotProvided />;
    return (
      <dl className="grid gap-1">
        {entries.map(([k, v]) => (
          <div key={k} className="flex flex-wrap gap-x-2">
            <dt className="text-muted-foreground">{labelFor(k)}:</dt>
            <dd>{show(v)}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return String(value);
}

/** "pickupSameAsBusiness" / "low_stock_threshold" → "Pickup same as business" / "Low stock threshold". */
export function labelFor(key: string): string {
  return humanize(key.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase());
}

/** Shows a code character by character (monospace), for PAN, GSTIN, IFSC and similar. */
export function code(value: string | null | undefined): React.ReactNode {
  return value && value.trim() ? <span className="font-mono text-[15px] tracking-wide break-all select-all">{value}</span> : <NotProvided />;
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="mb-3 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <ArrowLeft className="size-4" aria-hidden="true" />
      {children}
    </Link>
  );
}

export function ReviewSection({ id, title, description, children, actions }: { id: string; title: string; description?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div id={id} className="scroll-mt-24">
      <Card title={title} description={description} actions={actions} bodyClassName="grid gap-5">
        {children}
      </Card>
    </div>
  );
}

export function Fields({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return <DetailList items={items} />;
}

/** Answers not already shown in a section above, so nothing the seller submitted is left out. */
export function OtherAnswers({ answers, shown }: { answers: Record<string, unknown>; shown: ReadonlySet<string> }) {
  const rest = Object.entries(answers).filter(([k]) => !shown.has(k));
  if (!rest.length) return <p className="text-sm text-muted-foreground">Every answer is shown in the sections above.</p>;
  return <Fields items={rest.sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ label: labelFor(k), value: show(v) }))} />;
}

export function SectionNav({ items }: { items: { id: string; label: string }[] }) {
  return (
    <nav aria-label="Review sections" className="mb-5 flex flex-wrap gap-1.5">
      {items.map((item) => (
        <a key={item.id} href={`#${item.id}`} className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          {item.label}
        </a>
      ))}
    </nav>
  );
}

// ---------------------------------------------------------------- documents

const formatSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

function linkUrl(link: DocumentLink): string {
  // Documents kept on the API server come back as an API path; Cloudinary ones as a full signed URL.
  return mediaUrl(link.url) ?? link.url;
}

export function DocumentsGrid({ sellerId, documents, viewable, empty }: { sellerId: string; documents: SellerDocument[]; viewable: boolean; empty: string }) {
  const current = documents.filter((d) => !d.replaced_at);
  const replaced = documents.filter((d) => d.replaced_at);
  if (!documents.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid gap-5">
      {!viewable && documents.some((d) => d.storage === "cloudinary") && (
        <InlineAlert tone="warning" title="Previews unavailable on this server">
          These files are stored privately in the Seller App&apos;s Cloudinary account. The API needs the same CLOUDINARY_* settings to open them.
        </InlineAlert>
      )}
      <ul className="grid gap-4 lg:grid-cols-2">
        {current.map((d) => (
          <li key={d.id}>
            <DocumentCard sellerId={sellerId} doc={d} viewable={viewable || d.storage !== "cloudinary"} />
          </li>
        ))}
      </ul>
      {replaced.length > 0 && (
        <details className="rounded-xl border border-border p-3">
          <summary className="cursor-pointer text-sm font-medium">Earlier uploads replaced by the seller ({replaced.length})</summary>
          <ul className="mt-3 grid gap-4 lg:grid-cols-2">
            {replaced.map((d) => (
              <li key={d.id}>
                <DocumentCard sellerId={sellerId} doc={d} viewable={viewable || d.storage !== "cloudinary"} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function DocumentCard({ sellerId, doc, viewable }: { sellerId: string; doc: SellerDocument; viewable: boolean }) {
  const preview = useApi(() => (viewable ? sellersApi.documentLink(sellerId, doc.id) : Promise.resolve(null)), [viewable, sellerId, doc.id]);
  const [fresh, setFresh] = React.useState<DocumentLink | null>(null);
  const [failure, setFailure] = React.useState<string | null>(null);
  const [opening, setOpening] = React.useState(false);
  const link = fresh ?? preview.data ?? null;
  const error = failure ?? preview.error;
  const isImage = doc.content_type.startsWith("image/");
  const isPdf = doc.content_type === "application/pdf";
  const retry = () => {
    setFailure(null);
    setFresh(null);
    preview.reload();
  };

  // Signed links last a few minutes, so "Open" always asks for a fresh one.
  const open = async () => {
    setOpening(true);
    const tab = window.open("", "_blank");
    try {
      const next = await sellersApi.documentLink(sellerId, doc.id);
      setFresh(next);
      if (tab) {
        tab.opener = null;
        tab.location.href = linkUrl(next);
      }
    } catch (e) {
      tab?.close();
      setFailure(e instanceof ApiError ? e.message : "The document couldn't be opened.");
    } finally {
      setOpening(false);
    }
  };

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card" aria-label={doc.label}>
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-foreground">{doc.label}</h4>
          <p className="mt-0.5 text-xs break-all text-muted-foreground">
            {doc.file_name} · {formatSize(doc.size_bytes)}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StatusBadge domain="sellerDocument" value={doc.status} />
          {doc.replaced_at && <Badge tone="neutral">Replaced {formatDate(doc.replaced_at)}</Badge>}
        </div>
      </div>
      <div className="grid min-h-56 place-items-center bg-secondary/40">
        {!viewable ? (
          <PreviewMessage icon={FileText} text="Preview unavailable on this server" />
        ) : error ? (
          <div className="grid justify-items-center gap-2 p-4 text-center">
            <PreviewMessage icon={ImageOff} text={error} />
            <Button size="sm" variant="outline" onClick={retry}>
              <RefreshCw aria-hidden="true" />
              Try again
            </Button>
          </div>
        ) : !link ? (
          <PreviewMessage icon={FileText} text="Loading preview…" />
        ) : isImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link, outside next/image's sources
          <img src={linkUrl(link)} alt={`${doc.label} (${doc.file_name})`} className="max-h-96 w-full bg-white object-contain" onError={() => setFailure("The preview couldn't be loaded. Open it instead.")} />
        ) : isPdf ? (
          <iframe src={linkUrl(link)} title={`${doc.label} (${doc.file_name})`} className="h-96 w-full bg-white" />
        ) : (
          <PreviewMessage icon={FileText} text={`No preview for ${doc.content_type}. Open it instead.`} />
        )}
      </div>
      <div className="grid gap-3 px-4 py-3">
        <DetailList
          items={[
            { label: "Document number", value: code(doc.doc_number) },
            { label: "Valid until", value: doc.expires_on ? formatDate(doc.expires_on) : <NotProvided /> },
            { label: "Uploaded", value: doc.uploaded_at ? formatDateTime(doc.uploaded_at) : <NotProvided /> },
            { label: "Reviewed", value: doc.reviewed_at ? formatDateTime(doc.reviewed_at) : "Not yet" },
            ...(doc.review_note ? [{ label: "Review note", value: doc.review_note }] : []),
            { label: "Type", value: `${humanize(doc.doc_type)} · ${doc.content_type}` },
          ]}
        />
        <div>
          <Button variant="outline" size="sm" onClick={() => void open()} disabled={!viewable} loading={opening}>
            <ExternalLink aria-hidden="true" />
            View full / download
          </Button>
        </div>
      </div>
    </article>
  );
}

function PreviewMessage({ icon: Icon, text }: { icon: typeof FileText; text: string }) {
  return (
    <span className="grid justify-items-center gap-2 p-6 text-center text-sm text-muted-foreground">
      <Icon className="size-7" aria-hidden="true" />
      {text}
    </span>
  );
}
