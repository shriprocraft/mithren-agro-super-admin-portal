"use client";

import * as React from "react";
import { CircleHelp, Download, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/client";
import type { ApiState } from "@/lib/api/hooks";
import type { Unclear } from "@/lib/api/types";
import { InlineAlert, LoadingState, NeedsClarification } from "./primitives";
import { useToast } from "./toast";

/**
 * Renders `children(data)` once the API has answered, a loading state before that, and an error with a retry
 * button if the first load failed. A failed reload keeps the last data on screen with the error above it.
 */
export function ApiView<T>({ state, children, label = "Loading…" }: { state: ApiState<T>; children: (data: T) => React.ReactNode; label?: string }) {
  if (state.data === undefined) {
    if (state.error) return <LoadError message={state.error} onRetry={state.reload} />;
    return <LoadingState label={label} />;
  }
  return (
    <>
      {state.error && <LoadError message={state.error} onRetry={state.reload} className="mb-4" />}
      {children(state.data)}
    </>
  );
}

export function LoadError({ message, onRetry, className }: { message: string; onRetry: () => void; className?: string }) {
  return (
    <InlineAlert tone="danger" title="Couldn't load this from the admin API" className={className}>
      <p>{message}</p>
      <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
        <RotateCw aria-hidden="true" />
        Try again
      </Button>
    </InlineAlert>
  );
}

/** A value the API can't give yet: "Needs clarification" (rule not agreed) or "Not available" (data not visible here). */
export function UnclearValue({ value, compact = false }: { value: Unclear; compact?: boolean }) {
  if (value.status === "needs_clarification") {
    return compact ? <NeedsClarification compact /> : <NeedsClarification>{value.reason}</NeedsClarification>;
  }
  if (compact) {
    return (
      <span title={value.reason} className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-muted-foreground ring-1 ring-border ring-inset">
        <CircleHelp className="size-3" aria-hidden="true" />
        Not available
      </span>
    );
  }
  return (
    <div role="note" className="flex gap-2.5 rounded-2xl border border-border bg-soft px-4 py-3 text-[13px] leading-relaxed text-foreground">
      <CircleHelp className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div>
        <p className="font-semibold text-muted-foreground">Not available</p>
        <p className="mt-0.5 text-muted-foreground">{value.reason}</p>
      </div>
    </div>
  );
}

/** Downloads a CSV the server builds (and records in the audit log). */
export function ApiCsvButton({ onExport, label = "Export CSV", disabled, filename }: { onExport: () => Promise<void>; label?: string; disabled?: boolean; filename: string }) {
  const toast = useToast();
  const [pending, setPending] = React.useState(false);
  const run = async () => {
    setPending(true);
    try {
      await onExport();
      toast.success(`Downloaded ${filename}. The export is recorded in the audit log.`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(false);
    }
  };
  return (
    <Button variant="outline" onClick={run} loading={pending} disabled={disabled}>
      <Download aria-hidden="true" />
      {label}
    </Button>
  );
}

/** Notice for records the API stores but checkout and the storefront don't use yet (`enforced: false`). */
export function RecordedOnlyNotice({ children }: { children: React.ReactNode }) {
  return (
    <InlineAlert tone="info" title="Recorded only" className="mb-5">
      {children}
    </InlineAlert>
  );
}
