"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Send } from "lucide-react";
import { cn } from "cn";
import { ApiView } from "@/components/admin/api-state";
import { DataTable, RowLink, type Column } from "@/components/admin/data-table";
import { Field } from "@/components/admin/field";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, DetailList, InlineAlert, LoadingState, PageHeader, SectionTitle, StatusBadge, Timeline } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { Button } from "@/components/ui/button";
import { Dialog, SheetContent } from "@/components/ui/dialog";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { staffApi, supportApi } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { StaffMember, Ticket, TicketDetail as TicketDetailData, TicketPriority, TicketStatus } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

const PRIORITY_RANK: Record<TicketPriority, number> = { low: 0, medium: 1, high: 2, urgent: 3 };

export function SupportView() {
  const params = useSearchParams();
  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [priority, setPriority] = React.useState("");
  const [assignee, setAssignee] = React.useState("");
  const [requester, setRequester] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(params.get("ticket"));
  const list = useApi(
    () => supportApi.list({ status: status || undefined, priority: priority || undefined, assignee_id: assignee && assignee !== "unassigned" ? assignee : undefined }),
    [status, priority, assignee],
  );
  const staff = useApi(() => staffApi.list(), []);
  const rows = (list.data?.items ?? []).filter(
    (t) =>
      (!requester || t.requester.type === requester) &&
      (assignee !== "unassigned" || t.assignee === null) &&
      matchesSearch(query, [t.id, t.subject, t.order_number, t.requester.name]),
  );

  const columns: Column<Ticket>[] = [
    { key: "subject", header: "Ticket", sortValue: (t) => t.subject, cell: (t) => <RowLink onClick={() => setSelectedId(t.id)} sub={`${t.message_count} message${t.message_count === 1 ? "" : "s"}${t.order_number ? ` · ${t.order_number}` : ""}`}>{t.subject}</RowLink> },
    { key: "requester", header: "Requester", sortValue: (t) => t.requester.name, cell: (t) => <div><p>{t.requester.name ?? t.requester.id}</p><p className="text-xs text-muted-foreground capitalize">{t.requester.type}</p></div> },
    { key: "priority", header: "Priority", sortValue: (t) => PRIORITY_RANK[t.priority], cell: (t) => <StatusBadge domain="priority" value={t.priority} /> },
    { key: "status", header: "Status", sortValue: (t) => t.status, cell: (t) => <StatusBadge domain="ticket" value={t.status} /> },
    { key: "assignee", header: "Assignee", sortValue: (t) => t.assignee?.name ?? "", cell: (t) => t.assignee?.name ?? <span className="text-muted-foreground">Unassigned</span> },
    { key: "updated", header: "Updated", sortValue: (t) => t.updated_at, cell: (t) => <span className="whitespace-nowrap">{formatDateTime(t.updated_at)}</span> },
  ];

  return (
    <>
      <PageHeader title="Support" description="Customer and seller support tickets with status, priority, assignment, replies and history." />
      <InlineAlert tone="info" title="Replies are recorded on the ticket" className="mb-5">
        No email, SMS or push notification is sent yet, and customers and sellers can&apos;t open tickets from their apps yet, so the list may be empty.
      </InlineAlert>
      <Card>
        <Toolbar>
          <SearchField label="Search tickets" placeholder="Subject, order or requester" value={query} onChange={setQuery} />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={statusOptions("ticket")} />
          <FilterSelect label="Priority" value={priority} onChange={setPriority} options={statusOptions("priority")} />
          <FilterSelect label="Assignee" value={assignee} onChange={setAssignee} options={[{ value: "unassigned", label: "Unassigned" }, ...(staff.data ?? []).map((s) => ({ value: s.id, label: s.name }))]} />
          <FilterSelect label="Requester" value={requester} onChange={setRequester} options={[{ value: "customer", label: "Customers" }, { value: "seller", label: "Sellers" }]} />
          <ClearFilters active={Boolean(query || status || priority || assignee || requester)} onClear={() => { setQuery(""); setStatus(""); setPriority(""); setAssignee(""); setRequester(""); }} />
        </Toolbar>
        <ApiView state={list} label="Loading tickets…">
          {() => <DataTable caption="Support tickets" rows={rows} columns={columns} getRowId={(t) => t.id} initialSort={{ key: "priority", direction: "desc" }} resetKey={`${query}|${status}|${priority}|${assignee}|${requester}`} minWidth={900} emptyTitle="No tickets" />}
        </ApiView>
      </Card>
      <TicketDrawer ticketId={selectedId} staff={staff.data ?? []} onClose={() => setSelectedId(null)} onChanged={list.reload} />
    </>
  );
}

function TicketDrawer({ ticketId, staff, onClose, onChanged }: { ticketId: string | null; staff: StaffMember[]; onClose: () => void; onChanged: () => void }) {
  const detail = useApi(() => (ticketId ? supportApi.get(ticketId) : Promise.resolve(null)), [ticketId]);
  const ticket = detail.data && detail.data.id === ticketId ? detail.data : null;
  return (
    <Dialog open={Boolean(ticketId)} onOpenChange={(o) => !o && onClose()}>
      {ticketId && (
        <SheetContent title={ticket?.subject ?? "Ticket"} description={ticket ? `${ticket.requester.name ?? ticket.requester.id} · ${ticket.requester.type}` : undefined}>
          {ticket ? (
            <TicketDetail ticket={ticket} staff={staff} onChanged={() => { detail.reload(); onChanged(); }} />
          ) : detail.error ? (
            <InlineAlert tone="danger" title="Couldn't load this ticket">{detail.error}</InlineAlert>
          ) : (
            <LoadingState />
          )}
        </SheetContent>
      )}
    </Dialog>
  );
}

function TicketDetail({ ticket, staff, onChanged }: { ticket: TicketDetailData; staff: StaffMember[]; onChanged: () => void }) {
  const { act, toast } = useAdmin();
  const [reply, setReply] = React.useState("");
  const [replyError, setReplyError] = React.useState<string | null>(null);
  const [sending, setSending] = React.useState(false);
  const assignable = staff.filter((s) => s.status === "active" || s.id === ticket.assignee?.id);

  const update = (body: { status?: TicketStatus; priority?: TicketPriority; assignee_id?: string | null }, message: string) => act(() => supportApi.update(ticket.id, body), message, onChanged);
  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    if (!reply.trim()) return setReplyError("Write a reply before adding it.");
    setSending(true);
    try {
      await supportApi.reply(ticket.id, reply.trim());
      toast.success("Reply added to the ticket.");
      setReply("");
      onChanged();
    } catch (error) {
      setReplyError(errorMessage(error));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Status">
          <NativeSelect value={ticket.status} onChange={(e) => update({ status: e.target.value as TicketStatus }, "Ticket status changed.")}>
            {statusOptions("ticket").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Priority">
          <NativeSelect value={ticket.priority} onChange={(e) => update({ priority: e.target.value as TicketPriority }, "Ticket priority changed.")}>
            {statusOptions("priority").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Assignee">
          <NativeSelect value={ticket.assignee?.id ?? ""} onChange={(e) => update({ assignee_id: e.target.value || null }, e.target.value ? "Ticket assigned." : "Ticket unassigned.")}>
            <option value="">Unassigned</option>
            {assignable.map((s) => (
              <option key={s.id} value={s.id} disabled={s.status !== "active"}>
                {s.name}
                {s.status !== "active" ? " (inactive)" : ""}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <DetailList
        items={[
          { label: "Requester", value: `${ticket.requester.name ?? ticket.requester.id} (${ticket.requester.type})` },
          { label: "Related order", value: ticket.order_number ? <Link href={`/admin/orders?order=${encodeURIComponent(ticket.order_number)}`} className="text-primary hover:underline">{ticket.order_number}</Link> : "—" },
          { label: "Opened", value: formatDateTime(ticket.created_at) },
          { label: "Last updated", value: formatDateTime(ticket.updated_at) },
        ]}
      />

      <section>
        <SectionTitle>Conversation</SectionTitle>
        {ticket.messages.length ? (
          <ol className="space-y-3">
            {ticket.messages.map((m) => (
              <li key={m.id} className={cn("max-w-[90%] rounded-2xl px-4 py-3 text-sm", m.author === "staff" ? "ml-auto bg-secondary" : "bg-soft ring-1 ring-border")}>
                <p className="text-xs font-medium text-muted-foreground">{m.author_name} · {formatDateTime(m.at)}</p>
                <p className="mt-1 leading-relaxed whitespace-pre-wrap">{m.body}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">No messages yet.</p>
        )}
        {ticket.status === "closed" ? (
          <p className="mt-4 text-sm text-muted-foreground">This ticket is closed. Reopen it (change the status) to reply.</p>
        ) : (
          <form onSubmit={sendReply} noValidate className="mt-4 grid gap-2">
            <Field label="Reply" error={replyError} hint="Added to the ticket. A reply moves an open ticket to In progress. It isn't emailed to the requester yet.">
              <Textarea value={reply} onChange={(e) => { setReply(e.target.value); setReplyError(null); }} maxLength={5000} placeholder="Write a reply…" />
            </Field>
            <Button type="submit" className="justify-self-end" loading={sending}>
              <Send aria-hidden="true" />
              Add reply
            </Button>
          </form>
        )}
      </section>

      <section>
        <SectionTitle>History</SectionTitle>
        <Timeline items={[...ticket.history].reverse().map((h) => ({ at: formatDateTime(h.at), title: h.summary, meta: h.actor }))} />
      </section>
    </div>
  );
}
