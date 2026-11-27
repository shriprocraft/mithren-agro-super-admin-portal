"use client";

import * as React from "react";
import Link from "next/link";
import { Bike, UserPlus } from "lucide-react";
import { ApiView } from "@/components/admin/api-state";
import { DataTable, RowLink, type Column } from "@/components/admin/data-table";
import { ClearFilters, FilterSelect, SearchField, Toolbar } from "@/components/admin/filters";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { buttonVariants } from "@/components/ui/button";
import { deliveryPartnersApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { ProvisionedPartner } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { matchesSearch } from "@/lib/table";
import { PincodeBadges } from "./partner-parts";

const VEHICLES: Record<string, string> = { bike: "Bike", scooter: "Scooter", ev: "Electric vehicle" };

export function PartnersView() {
  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState("");
  const list = useApi(() => deliveryPartnersApi.list(), []);
  const partners = React.useMemo(() => list.data?.items ?? [], [list.data]);
  const digits = query.replace(/\D/g, "");
  const rows = partners.filter(
    (p) =>
      (!status || p.account_status === status) &&
      (!query.trim() ||
        matchesSearch(query, [p.full_name, p.email, p.vehicle_number]) ||
        (digits.length > 0 && (p.phone.includes(digits) || p.pincodes.some((c) => c.startsWith(digits))))),
  );
  const href = (p: ProvisionedPartner) => `/admin/delivery-partners/${encodeURIComponent(p.id)}`;

  const columns: Column<ProvisionedPartner>[] = [
    { key: "name", header: "Partner", sortValue: (p) => p.full_name, cell: (p) => <RowLink href={href(p)} sub={<span className="font-mono">{p.email ?? p.phone}</span>}>{p.full_name}</RowLink> },
    { key: "phone", header: "Mobile", sortValue: (p) => p.phone, cell: (p) => <span className="font-mono text-xs">{p.phone}</span> },
    { key: "pincodes", header: "Serviceable pincodes", cell: (p) => <PincodeBadges codes={p.pincodes} max={4} /> },
    { key: "vehicle", header: "Vehicle", sortValue: (p) => p.vehicle_type, cell: (p) => (p.vehicle_type ? `${VEHICLES[p.vehicle_type] ?? p.vehicle_type}${p.vehicle_number ? ` · ${p.vehicle_number}` : ""}` : "—") },
    { key: "orders", header: "Active orders", align: "right", sortValue: (p) => p.active_orders, cell: (p) => p.active_orders },
    { key: "login", header: "Last sign-in", sortValue: (p) => p.last_login_at, cell: (p) => (p.last_login_at ? formatDateTime(p.last_login_at) : "Never") },
    { key: "created", header: "Added", sortValue: (p) => p.created_at, cell: (p) => formatDate(p.created_at) },
    { key: "status", header: "Access", sortValue: (p) => p.account_status, cell: (p) => <StatusBadge domain="partnerAccess" value={p.account_status} /> },
  ];

  return (
    <>
      <PageHeader
        title="Delivery partners"
        description="Partners are onboarded offline: only accounts created here can sign in to the Delivery Portal. Assign the pincodes each partner serves, and suspend access at any time."
        actions={
          <Link href="/admin/delivery-partners/new" className={buttonVariants()}>
            <UserPlus aria-hidden="true" />
            Add delivery partner
          </Link>
        }
      />
      <Card>
        <Toolbar>
          <SearchField label="Search partners" placeholder="Name, email, mobile number or pincode" value={query} onChange={setQuery} />
          <FilterSelect label="Access" value={status} onChange={setStatus} options={[{ value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }]} />
          <ClearFilters active={Boolean(query || status)} onClear={() => { setQuery(""); setStatus(""); }} />
        </Toolbar>
        <ApiView state={list} label="Loading delivery partners…">
          {() =>
            partners.length === 0 ? (
              <EmptyState
                icon={Bike}
                title="No delivery partners yet"
                description="Add a partner to give them Delivery Portal access."
                action={<Link href="/admin/delivery-partners/new" className={buttonVariants()}><UserPlus aria-hidden="true" />Add delivery partner</Link>}
              />
            ) : (
              <DataTable caption="Delivery partners" rows={rows} columns={columns} getRowId={(p) => p.id} initialSort={{ key: "name", direction: "asc" }} resetKey={`${query}|${status}`} />
            )
          }
        </ApiView>
      </Card>
    </>
  );
}
