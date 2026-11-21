"use client";

import * as React from "react";
import { ApiCsvButton, ApiView } from "@/components/admin/api-state";
import { DataTable, RowLink, type Column } from "@/components/admin/data-table";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, DetailList, PageHeader } from "@/components/admin/primitives";
import { DateRangeFilter } from "@/components/admin/widgets";
import { Dialog, SheetContent } from "@/components/ui/dialog";
import { auditApi, type AuditQuery } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { AuditEvent } from "@/lib/api/types";
import { liveRange, type DateRange } from "@/lib/dates";
import { formatDateTime, humanize } from "@/lib/format";
import { matchesSearch } from "@/lib/table";

/** A before/after value as text (the API stores JSON values). */
function show(value: unknown): string {
  if (value === undefined || value === null) return "—";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

export function AuditView() {
  const [query, setQuery] = React.useState("");
  const [actor, setActor] = React.useState("");
  const [target, setTarget] = React.useState("");
  const [action, setAction] = React.useState("");
  const [range, setRange] = React.useState<DateRange>(() => liveRange("30d"));
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const filters: AuditQuery = { from: range.from, to: range.to, actor_id: actor || undefined, target_type: target || undefined, action: action || undefined };
  const list = useApi(() => auditApi.list(filters), [range.from, range.to, actor, target, action]);
  // Filter options come from the events in the date range (before the other filters), so they never empty themselves.
  const inRange = useApi(() => auditApi.list({ from: range.from, to: range.to }), [range.from, range.to]);
  const events = list.data?.items ?? [];
  const selected = events.find((e) => e.id === selectedId);
  const optionSource = inRange.data?.items ?? events;
  const actors = [...new Map(optionSource.map((a) => [a.actor_id, a.actor_name])).entries()];
  const targets = [...new Set(optionSource.map((a) => a.target_type))].sort();
  const actions = [...new Set(optionSource.map((a) => a.action))].sort();
  const rows = events.filter((a) => matchesSearch(query, [a.summary, a.target_id, a.action, a.actor_name, a.note]));

  const columns: Column<AuditEvent>[] = [
    { key: "at", header: "Timestamp", sortValue: (a) => a.at, cell: (a) => <span className="whitespace-nowrap">{formatDateTime(a.at)}</span> },
    { key: "actor", header: "Actor", sortValue: (a) => a.actor_name, cell: (a) => a.actor_name },
    { key: "action", header: "Action", sortValue: (a) => a.action, cell: (a) => <RowLink onClick={() => setSelectedId(a.id)} sub={<code className="text-[11px]">{a.action}</code>}>{a.summary}</RowLink> },
    { key: "target", header: "Target", sortValue: (a) => `${a.target_type}:${a.target_id}`, cell: (a) => <div><p>{humanize(a.target_type)}</p><p className="max-w-[12rem] truncate text-xs text-muted-foreground">{a.target_id}</p></div> },
    { key: "change", header: "Before → after", cell: (a) => (a.before || a.after ? <ChangeSummary event={a} /> : <span className="text-muted-foreground">—</span>) },
  ];

  return (
    <>
      <PageHeader
        title="Audit logs"
        description="Every change made in the Super Admin Portal: who did it, to which record and when, with before and after values. The log is written by the server in the same transaction as each change and can't be edited or deleted."
      />
      <Card
        title={list.data ? `${list.data.total} event${list.data.total === 1 ? "" : "s"}` : "Events"}
        actions={<ApiCsvButton filename="admin-audit-log.csv" onExport={() => auditApi.exportCsv(filters)} />}
      >
        <Toolbar>
          <SearchField label="Search the loaded events" placeholder="Summary, target ID, action or note" value={query} onChange={setQuery} />
          <FilterSelect label="Actor" value={actor} onChange={setActor} options={actors.map(([id, name]) => ({ value: id, label: name }))} />
          <FilterSelect label="Target type" value={target} onChange={setTarget} options={targets.map((t) => ({ value: t, label: humanize(t) }))} />
          <FilterSelect label="Action" value={action} onChange={setAction} options={actions.map((a) => ({ value: a, label: a }))} />
          <DateRangeFilter value={range} onChange={setRange} live />
          <ClearFilters active={Boolean(query || actor || target || action)} onClear={() => { setQuery(""); setActor(""); setTarget(""); setAction(""); }} />
        </Toolbar>
        <ApiView state={list} label="Loading the audit log…">
          {(data) => (
            <>
              {data.total > data.items.length && (
                <p className="mb-3 text-xs text-muted-foreground">Showing the newest {data.items.length} of {data.total} events. Narrow the filters, or export the CSV for all of them.</p>
              )}
              <DataTable caption="Audit log" rows={rows} columns={columns} getRowId={(a) => a.id} initialSort={{ key: "at", direction: "desc" }} resetKey={`${query}|${actor}|${target}|${action}|${range.from}|${range.to}`} pageSize={15} minWidth={960} />
            </>
          )}
        </ApiView>
      </Card>
      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelectedId(null)}>
        {selected && (
          <SheetContent title={selected.summary} description={formatDateTime(selected.at)}>
            <div className="grid gap-5">
              <DetailList
                items={[
                  { label: "Actor", value: `${selected.actor_name} (${selected.actor_id})` },
                  { label: "Action", value: <code className="text-xs">{selected.action}</code> },
                  { label: "Target", value: `${humanize(selected.target_type)} · ${selected.target_id}` },
                  { label: "Timestamp", value: `${formatDateTime(selected.at)} (${selected.at})` },
                  ...(selected.note ? [{ label: "Reason or note", value: selected.note }] : []),
                ]}
              />
              {(selected.before || selected.after) && (
                <div className="relative overflow-x-auto rounded-xl border border-border">
                  <table className="w-full min-w-[420px] text-sm">
                    <caption className="sr-only">Changed fields</caption>
                    <thead className="bg-secondary/70 text-left text-[13px] font-semibold text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-3 py-2">Field</th>
                        <th scope="col" className="px-3 py-2">Before</th>
                        <th scope="col" className="px-3 py-2">After</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {[...new Set([...Object.keys(selected.before ?? {}), ...Object.keys(selected.after ?? {})])].map((k) => (
                        <tr key={k}>
                          <th scope="row" className="px-3 py-2 text-left font-medium">{k}</th>
                          <td className="px-3 py-2 break-words text-muted-foreground">{show(selected.before?.[k])}</td>
                          <td className="px-3 py-2 break-words">{show(selected.after?.[k])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </SheetContent>
        )}
      </Dialog>
    </>
  );
}

function ChangeSummary({ event }: { event: AuditEvent }) {
  const keys = [...new Set([...Object.keys(event.before ?? {}), ...Object.keys(event.after ?? {})])].slice(0, 2);
  return (
    <ul className="space-y-0.5 text-xs">
      {keys.map((k) => (
        <li key={k} className="max-w-[16rem] truncate">
          <span className="text-muted-foreground">{k}:</span> {show(event.before?.[k])} → <span className="font-medium">{show(event.after?.[k])}</span>
        </li>
      ))}
    </ul>
  );
}
