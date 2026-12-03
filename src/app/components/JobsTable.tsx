import { RecordMenu, RecordOptions } from "./RecordMenu";
import { DropdownMenuCheckboxItem, DropdownMenuItem } from "./ui/dropdown-menu";
import { formatInvoiceNumber } from "../../invoiceNumber";
import { SelectField, SelectOption } from "./ui/select";
import { useSearchText, useViewParam } from "../viewState";
import { Fragment, useMemo, useState } from "react";
import { recordDay, recordDayLabel } from "../../recordDay";
import { ArrowUpDown, ChevronDown, ChevronUp, PenSquare, Search, Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import { StatusPill } from "./StatusPill";
import { Badge } from "./ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { jobId, jobType, selectJobs, type JobFilter, type JobSortKey, type JobTableRecord } from "../../jobsTable";

const currency = (value: number) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(value);
const columns: { label: string; key: JobSortKey; numeric?: boolean }[] = [
  { label: "Job ID", key: "jobId" }, { label: "Client", key: "clientName" }, { label: "Service type", key: "type" }, { label: "Staff", key: "staffName" },
  { label: "Selling price", key: "sellingPrice", numeric: true }, { label: "Total cost", key: "totalCost", numeric: true },
  { label: "Profit", key: "profit", numeric: true }, { label: "Margin", key: "marginPct", numeric: true }, { label: "Status", key: "status" },
];
const filters: { label: string; value: JobFilter }[] = [
  { label: "All", value: "all" }, { label: "In progress", value: "inProgress" }, { label: "Finished", value: "finished" },
];
const typeFilters = ["Repair", "Custom", "Cleaning", "Resize"];
function Cost({ value }: { value: number | null }) {
  return value == null || value === 0 ? <span className="text-muted-foreground">—</span> : <>{currency(value)}</>;
}

export function JobsTable<T extends JobTableRecord>({ jobs, onEdit, onDelete, onApprove, canApprove, onReady, onFinish }: {
  jobs: T[]; onEdit: (job: T) => void; onDelete: (job: T) => void;
  canApprove: (job: T) => boolean;
  onApprove: (job: T) => void; onReady: (job: T) => void; onFinish: (job: T) => void;
}) {
  const [query, setQuery] = useSearchText("jobSearch");
  const [filter, setFilter] = useViewParam<JobFilter>("jobStatus", "all", value => filters.some(item => item.value === value));
  const [typeFilter, setTypeFilter] = useViewParam<string>("jobType", "all", value => value === "all" || typeFilters.includes(value));
  const [missingCostsOnly, setMissingCostsOnly] = useViewParam<boolean>("jobMissingCosts", false);
  const [sortKey, setSortKey] = useViewParam<JobSortKey>("jobSort", "jobId", value => columns.some(column => column.key === value));
  const [dateAscending, setDateAscending] = useViewParam<boolean>("jobDateAscending", false);
  const [ascending, setAscending] = useViewParam<boolean>("jobAscending", false);
  const [page, setPage] = useViewParam<number>("jobPage", 1);
  const [pageSize, setPageSize] = useViewParam<number>("jobSize", 25, value => [10, 25, 50].includes(value));
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const result = useMemo(() => selectJobs(jobs, { query, filter, type: typeFilter, missingCostsOnly, sortKey, direction: ascending ? 1 : -1, dateAscending, page, pageSize }), [jobs, query, filter, typeFilter, missingCostsOnly, sortKey, ascending, dateAscending, page, pageSize]);
  const toggleSort = (key: JobSortKey) => {
    setSortKey(key);
    setAscending(sortKey !== key || !ascending);
    setPage(1);
  };
  return <div className="space-y-4">
    <div className="record-panel">
      <div className="record-toolbar">
        <div role="group" aria-label="Filter jobs by status" className="record-tabs">
          {filters.map(item => <button key={item.value} type="button"
            aria-pressed={filter === item.value} onClick={() => { setFilter(item.value); setPage(1); }}>
            {item.label}<span className="tabular-nums">{result.counts[item.value]}</span>
          </button>)}
        </div>
        <div className="record-search relative">
          <Search size={15} strokeWidth={1.5} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input aria-label="Search jobs" placeholder="Search..." value={query} onChange={event => { setQuery(event.target.value); setPage(1); }}
            className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        </div>
        <div className="record-controls">
          <RecordMenu label="Filter" kind="filter">
            <RecordOptions label="Service type" value={typeFilter} options={[["all", "All service types"], ...typeFilters.map(type => [type, type] as const)]}
              onChange={value => { setTypeFilter(value); setPage(1); }} />
            {(result.missingCostsCount > 0 || missingCostsOnly) && <DropdownMenuCheckboxItem checked={missingCostsOnly}
              onCheckedChange={value => { setMissingCostsOnly(value); setPage(1); }}>Missing costs ({result.missingCostsCount})</DropdownMenuCheckboxItem>}
          </RecordMenu>
          <RecordMenu label="Sort" kind="sort">
            <RecordOptions label="Alphabetically within each day" value={sortKey === "clientName" ? String(ascending) : ""} options={[["true", "A to Z"], ["false", "Z to A"]]}
              onChange={value => { setSortKey("clientName"); setAscending(value === "true"); setPage(1); }} />
            <RecordOptions label="By date" value={String(dateAscending)} options={[["false", "Newest to oldest"], ["true", "Oldest to newest"]]}
              onChange={value => { setDateAscending(value === "true"); setPage(1); }} />
          </RecordMenu>
        </div>
      </div>
      <div className="jobs-table-scroll record-table" role="region" aria-label="Jobs table" tabIndex={0}>
        <table className="jobs-table">
          <caption className="sr-only">Job costing. Expand a job to inspect its cost breakdown.</caption>
          <colgroup><col className="jobs-client-column" /><col className="jobs-type-column" /><col className="jobs-staff-column" />
            <col /><col /><col /><col className="jobs-margin-column" /><col className="jobs-status-column" /><col className="jobs-actions-column" /></colgroup>
          <thead><tr>{columns.filter(column => column.key !== "jobId").map(column => <th key={column.key} scope="col"
            aria-sort={(sortKey === column.key || (column.key === "clientName" && sortKey === "jobId")) ? ascending ? "ascending" : "descending" : "none"}>
            <Button variant="ghost" className={`h-7 w-full gap-1 px-0 text-xs text-muted-foreground ${column.numeric ? "justify-end" : "justify-start"}`}
              onClick={() => toggleSort(column.key)}>
              {column.label}{sortKey === column.key ? ascending ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" /> : <ArrowUpDown size={14} aria-hidden="true" className="opacity-50" />}
            </Button>
            {column.key === "clientName" && <button type="button" className="record-secondary-sort" onClick={() => toggleSort("jobId")}>Job ID {sortKey === "jobId" && (ascending ? "↑" : "↓")}</button>}
          </th>)}<th scope="col">Actions</th></tr></thead>
          <tbody>{result.rows.map((job, index) => {
            const id = jobId(job), isExpanded = expanded.has(job.jobCostId);
            const detailsId = `job-breakdown-${encodeURIComponent(job.jobCostId)}`;
            return <Fragment key={job.jobCostId}>
              {(index === 0 || recordDay(result.rows[index - 1].jobDate) !== recordDay(job.jobDate)) && <tr className="record-day"><th colSpan={columns.length} scope="rowgroup">{recordDayLabel(recordDay(job.jobDate))}{index === 0 && result.continuedDay ? ' · continued' : ''}</th></tr>}
              <tr>
                <td><span className="record-title block truncate" title={job.clientName}>{job.clientName}</span><Tooltip><TooltipTrigger asChild><span className="job-id record-meta" tabIndex={0}>{id}</span></TooltipTrigger><TooltipContent>{id}</TooltipContent></Tooltip></td>
                <td>{jobType(job)}</td>
                <td>{job.staffName || "—"}</td>
                <td className="text-right">{currency(job.sellingPrice)}</td>
                <td className="text-right"><Cost value={job.totalCost} /></td>
                <td className={`text-right ${job.profit < 0 ? "text-warning" : "text-success"}`}>{currency(job.profit)}</td>
                <td className="text-right">{job.totalCost === 0 ? <span className="text-muted-foreground">—</span> : <Badge variant={job.marginPct >= 50 ? "success" : job.marginPct >= 25 ? "warning" : "neutral"}>{job.marginPct.toFixed(2)}%</Badge>}</td>
                <td><StatusPill status={job.status} ledger /></td>
                <td><div className="record-actions">
                  {job.status === "Pending" && canApprove(job) && <Button variant="ghost" className="record-action record-action-active" onClick={() => onApprove(job)}>Approve</Button>}
                  {["Approved", "In Progress"].includes(job.status) && <Button variant="ghost" className="record-action record-action-active" onClick={() => onReady(job)}>Mark ready</Button>}
                  {job.status === "Ready for Pickup" && <Button variant="ghost" className="record-action record-action-active" onClick={() => onFinish(job)}>Finish sale</Button>}
                  <Button variant="ghost" className="record-action" aria-expanded={isExpanded} aria-controls={isExpanded ? detailsId : undefined}
                    onClick={() => setExpanded(current => {
                      const next = new Set(current);
                      if (next.has(job.jobCostId)) next.delete(job.jobCostId);
                      else next.add(job.jobCostId);
                      return next;
                    })}>{isExpanded ? "Hide details" : "View details"}</Button>
                  <RecordMenu label={`Actions for job ${id}`} kind="actions">
                    <DropdownMenuItem onSelect={() => onEdit(job)}><PenSquare />Edit job</DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onSelect={() => onDelete(job)}><Trash2 />Delete job</DropdownMenuItem>
                  </RecordMenu>
                </div></td>
              </tr>
              {isExpanded && <tr id={detailsId} className="jobs-breakdown-row"><td colSpan={columns.length}>
                <section aria-label={`Cost breakdown for ${id}`} className="jobs-breakdown-card">
                  <h2>Cost breakdown</h2>
                  <div className="jobs-breakdown-grid">
                    <section><h3>Materials</h3><dl><div><dt>Gold used</dt><dd>{job.goldUsed === 0 ? <span className="text-muted-foreground">—</span> : `${job.goldUsed.toFixed(2)} g`}</dd></div><div><dt>Gold scrap</dt><dd>{!job.goldScrap ? <span className="text-muted-foreground">—</span> : `${job.goldScrap.toFixed(2)} g`}</dd></div><div><dt>Gold price / g</dt><dd><Cost value={job.goldCostPerG} /></dd></div><div><dt>Gold cost</dt><dd><Cost value={job.goldCost} /></dd></div></dl></section>
                    <section><h3>Labor &amp; stone</h3><dl><div><dt>Labor</dt><dd><Cost value={job.laborCost} /></dd></div><div><dt>Stone</dt><dd><Cost value={job.stoneCost} /></dd></div><div><dt>Labor &amp; stone total</dt><dd><Cost value={job.laborCost + (job.stoneCost ?? 0)} /></dd></div></dl></section>
                    <section><h3>Pricing</h3><dl><div><dt>Selling price</dt><dd>{currency(job.sellingPrice)}</dd></div><div><dt>Total cost</dt><dd><Cost value={job.totalCost} /></dd></div><div><dt>Profit</dt><dd className={job.profit < 0 ? "text-warning" : "text-success"}>{currency(job.profit)}</dd></div><div><dt>Margin</dt><dd>{job.totalCost === 0 ? <span className="text-muted-foreground">—</span> : <Badge variant={job.marginPct >= 50 ? "success" : job.marginPct >= 25 ? "warning" : "neutral"}>{job.marginPct.toFixed(2)}%</Badge>}</dd></div></dl></section>
                  </div>
                  {job.status === "Approved" && <Button variant="secondary" className="record-action record-action-active mt-4" onClick={() => onFinish(job)}>Finish sale</Button>}
                </section>
              </td></tr>}
            </Fragment>;
          })}{!result.total && <tr><td colSpan={columns.length} className="py-12 text-center text-muted-foreground">No jobs match these filters.</td></tr>}</tbody>
        </table>
      </div>
    </div>
    <div className="jobs-pagination flex items-center justify-between gap-4 text-xs text-muted-foreground">
      <p role="status" aria-live="polite">{result.total ? `${result.start + 1}–${result.start + result.rows.length} of ${result.total} jobs` : "0 jobs"}</p>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 text-xs">Rows per page<SelectField aria-label="Rows per page" value={pageSize} onValueChange={value => { setPageSize(Number(value)); setPage(1); }}>{[10, 25, 50].map(size => <SelectOption key={size} value={size}>{size}</SelectOption>)}</SelectField></div>
        <nav aria-label="Jobs pagination" className="flex items-center gap-2">
          <Button variant="secondary" size="sm" disabled={result.page === 1} onClick={() => setPage(result.page - 1)}>Previous</Button>
          <span>Page {result.page} of {result.pageCount}</span>
          <Button variant="secondary" size="sm" disabled={result.page === result.pageCount} onClick={() => setPage(result.page + 1)}>Next</Button>
        </nav>
      </div>
    </div>
  </div>;
}
