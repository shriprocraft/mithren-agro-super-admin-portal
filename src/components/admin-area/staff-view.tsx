"use client";

import * as React from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { ApiView } from "@/components/admin/api-state";
import { DataTable, type Column } from "@/components/admin/data-table";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, NeedsClarification, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { useAdmin } from "@/components/admin/use-admin";
import { NAV_GROUPS } from "@/components/shell/nav";
import { NativeSelect } from "@/components/ui/input";
import { staffApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { StaffMember } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { statusMeta, statusOptions } from "@/lib/status";
import { matchesSearch } from "@/lib/table";

type Role = "super_admin" | "admin";

export function StaffView() {
  const { attempt, confirm, confirmDialog } = useAdmin();
  const [query, setQuery] = React.useState("");
  const [role, setRole] = React.useState("");
  const [status, setStatus] = React.useState("");
  const list = useApi(() => staffApi.list(), []);
  const staff = list.data ?? [];
  const rows = staff.filter((s) => (!role || s.role === role) && (!status || s.status === status) && matchesSearch(query, [s.name, s.email]));

  const changeRole = (s: StaffMember, next: Role) =>
    confirm({
      title: `Change ${s.name}'s role to ${statusMeta("role", next).label}?`,
      description:
        next === "super_admin"
          ? "Super Admin has full access to the portal. Their current sessions end, so they sign in again with the new role. The change is recorded in the audit log."
          : "What the Admin role may access isn't defined yet (Q-PERMISSIONS), so an Admin can't use the portal for now. Their current sessions end immediately.",
      confirmLabel: "Change role",
      tone: next === "admin" ? "danger" : "default",
      onConfirm: () => attempt(() => staffApi.changeRole(s.id, next), `${s.name} is now ${statusMeta("role", next).label}.`, list.reload),
    });

  const columns: Column<StaffMember>[] = [
    {
      key: "name",
      header: "Staff member",
      sortValue: (s) => s.name,
      cell: (s) => (
        <div>
          <p className="font-medium">
            {s.name}
            {s.is_you && <span className="ml-1.5 text-xs text-muted-foreground">(you)</span>}
          </p>
          <p className="text-xs text-muted-foreground">{s.email}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      sortValue: (s) => s.role,
      cell: (s) =>
        s.is_you || !s.role ? (
          s.role ? <StatusBadge domain="role" value={s.role} /> : <span className="text-muted-foreground">No admin role</span>
        ) : (
          <NativeSelect aria-label={`Role for ${s.name}`} value={s.role} onChange={(e) => changeRole(s, e.target.value as Role)} className="h-9 w-40 text-sm">
            {statusOptions("role").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </NativeSelect>
        ),
    },
    { key: "status", header: "Account", sortValue: (s) => s.status, cell: (s) => <StatusBadge domain="staff" value={s.status === "active" ? "active" : "inactive"} /> },
    { key: "active", header: "Last sign-in", sortValue: (s) => s.last_login_at, cell: (s) => (s.last_login_at ? formatDateTime(s.last_login_at) : <span className="text-muted-foreground">Never</span>) },
    { key: "created", header: "Created", sortValue: (s) => s.created_at, cell: (s) => formatDateTime(s.created_at) },
  ];

  return (
    <>
      <PageHeader title="Staff & permissions" description="Admin accounts and their roles. Every page and API call checks the role on the server." />
      <Card title="Staff">
        <Toolbar>
          <SearchField label="Search staff" placeholder="Name or email" value={query} onChange={setQuery} />
          <FilterSelect label="Role" value={role} onChange={setRole} options={statusOptions("role")} />
          <FilterSelect label="Account" value={status} onChange={setStatus} options={[{ value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }, { value: "closed", label: "Closed" }]} />
          <ClearFilters active={Boolean(query || role || status)} onClear={() => { setQuery(""); setRole(""); setStatus(""); }} />
        </Toolbar>
        <ApiView state={list} label="Loading staff…">
          {() => <DataTable caption="Staff members" rows={rows} columns={columns} getRowId={(s) => s.id} initialSort={{ key: "name", direction: "asc" }} resetKey={`${query}|${role}|${status}`} minWidth={760} />}
        </ApiView>
        <p className="mt-3 text-xs text-muted-foreground">
          New admin accounts are created by the platform team with the backend&apos;s <code>create_super_admin</code> script; inviting, deactivating or removing staff isn&apos;t offered yet. You can&apos;t change your own role.
        </p>
      </Card>

      <Card className="mt-6" title="Permission matrix" description="Roles: Super Admin and Admin.">
        <div className="mb-4">
          <NeedsClarification refId="Q-PERMISSIONS">
            Only Super Admin is defined (full access). The Admin role&apos;s permissions and any per-action rights (view / edit / approve / export) must be confirmed; until then the API refuses Admin accounts.
          </NeedsClarification>
          <p className="mt-3 text-sm text-muted-foreground">
            The investment module is still a browser demo with its own <Link href="/admin/investments/settings" className="font-medium text-primary underline">permission matrix</Link>.
          </p>
        </div>
        <div className="scrollbar-thin relative overflow-x-auto rounded-xl border border-border" role="region" aria-label="Permission matrix" tabIndex={0}>
          <table className="w-full min-w-[560px] text-sm">
            <caption className="sr-only">Access by role for each admin area</caption>
            <thead className="bg-secondary/70 text-left text-[13px] font-semibold text-muted-foreground">
              <tr>
                <th scope="col" className="px-3.5 py-2.5">Area</th>
                <th scope="col" className="px-3.5 py-2.5">Super Admin</th>
                <th scope="col" className="px-3.5 py-2.5">Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {NAV_GROUPS.flatMap((g) => g.items).map((item) => (
                <tr key={item.href}>
                  <th scope="row" className="px-3.5 py-2.5 text-left font-medium">{item.label}</th>
                  <td className="px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-1 text-success">
                      <Check className="size-4" aria-hidden="true" />
                      Full access
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5"><NeedsClarification compact /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {confirmDialog}
    </>
  );
}
