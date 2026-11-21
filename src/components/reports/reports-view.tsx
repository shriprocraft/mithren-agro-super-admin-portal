"use client";

import * as React from "react";
import { ApiCsvButton, ApiView } from "@/components/admin/api-state";
import { DataTable, type Column } from "@/components/admin/data-table";
import { FilterSelect } from "@/components/admin/filters";
import { Card, NeedsClarification, PageHeader, StatusBadge } from "@/components/admin/primitives";
import { DateRangeFilter } from "@/components/admin/widgets";
import { reportsApi } from "@/lib/api/admin";
import { useApi } from "@/lib/api/hooks";
import type { Report } from "@/lib/api/types";
import { liveRange, type DateRange } from "@/lib/dates";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";

type Row = Report["rows"][number];

export function ReportsView() {
  const summaries = useApi(() => reportsApi.list(), []);
  const [reportId, setReportId] = React.useState("sales");
  const [range, setRange] = React.useState<DateRange>(() => liveRange("30d"));
  const report = useApi(() => reportsApi.get(reportId, range), [reportId, range.from, range.to]);
  const summary = summaries.data?.find((r) => r.id === reportId);

  return (
    <>
      <PageHeader
        title="Reports"
        description="Marketplace reports for an IST date range (at most 366 days). Every figure is a plain count or sum of recorded values, labelled for what it is. CSV exports are built by the server, exclude contact details and are recorded in the audit log."
      />
      <Card>
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
            <FilterSelect
              label="Report"
              value={reportId}
              onChange={(v) => setReportId(v || "sales")}
              options={(summaries.data ?? [{ id: "sales", title: "Sales by day", status: "ok" as const, reason: null }]).map((r) => ({ value: r.id, label: r.status === "ok" ? r.title : `${r.title} (unavailable)` }))}
              allLabel={null}
              className="sm:w-64"
            />
            <DateRangeFilter value={range} onChange={setRange} live />
          </div>
          <ApiCsvButton
            filename={`mithren-${reportId}-report.csv`}
            disabled={(summary?.status ?? report.data?.status) !== "ok"}
            onExport={() => reportsApi.exportCsv(reportId, range)}
          />
        </div>
        <ApiView state={report} label="Running the report…">
          {(data) => (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold">{data.title}</h2>
                <StatusBadge domain="apiReport" value={data.status} />
              </div>
              <p className="-mt-2 mb-4 text-[13px] text-muted-foreground">{formatDate(data.range_from)} – {formatDate(data.range_to)}{data.rows.length >= 5000 ? " · showing the first 5,000 rows" : ""}</p>
              {data.status !== "ok" ? (
                <NeedsClarification>{data.reason}</NeedsClarification>
              ) : (
                <ReportTable report={data} />
              )}
            </>
          )}
        </ApiView>
      </Card>
    </>
  );
}

function ReportTable({ report }: { report: Report }) {
  const columns: Column<Row>[] = report.columns.map((c) => ({
    key: c.key,
    header: c.label,
    align: c.money || typeof report.rows[0]?.[c.key] === "number" ? "right" : undefined,
    sortValue: (r) => r[c.key],
    cell: (r) => {
      const v = r[c.key];
      if (v === null || v === undefined || v === "") return "—";
      if (c.money && typeof v === "number") return formatINR(v);
      if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return formatDateTime(v);
      if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return formatDate(v);
      return String(v);
    },
  }));
  return (
    <DataTable
      key={report.id}
      caption={report.title}
      rows={report.rows}
      columns={columns}
      getRowId={(r) => JSON.stringify(r)}
      resetKey={`${report.id}|${report.range_from}|${report.range_to}`}
      pageSize={12}
      minWidth={Math.max(640, report.columns.length * 130)}
      emptyTitle="No data in this range"
      emptyDescription="Choose a wider date range."
    />
  );
}
