import { Link, useLocation } from "react-router";
import { SelectField, SelectOption } from "./ui/select";
import { useSearchText, useViewParam } from "../viewState";
import { Fragment, useMemo, useState } from "react";
import { recordDay, recordDayLabel } from "../../recordDay";
import { ArrowUpDown, ChevronDown, ChevronRight, ChevronUp, PenSquare, Search, Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import { StatusPill } from "./StatusPill";
import { JobMarginPill } from "./JobMarginPill";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { isLowMargin, jobDueDate, jobGroup, jobId, jobMargin, jobType, selectJobs, type JobFilter, type JobSortKey, type JobTableRecord } from "../../jobsTable";

const pesos = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const currency = (value: number) => pesos.format(value);
const subtotalCurrency = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", trailingZeroDisplay: "stripIfInteger" });
const columns: { label: string; key: JobSortKey; numeric?: boolean; width?: string }[] = [
  { label: "Job ID", key: "jobId", width: "id" }, { label: "Client", key: "clientName", width: "client" }, { label: "Service type", key: "type", width: "type" }, { label: "Staff", key: "staffName", width: "staff" },
  { label: "Due", key: "deadline", width: "due" },
  { label: "Selling price", key: "sellingPrice", numeric: true }, { label: "Total cost", key: "totalCost", numeric: true },
  { label: "Profit", key: "profit", numeric: true }, { label: "Margin", key: "marginPct", numeric: true, width: "margin" }, { label: "Status", key: "status", width: "status" },
];
const filters: { label: string; value: JobFilter }[] = [
  { label: "In progress", value: "inProgress" }, { label: "All", value: "all" }, { label: "Finished", value: "finished" },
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
  const { search, state } = useLocation();
  const [query, setQuery] = useSearchText("jobSearch");
  const [filter, setFilter] = useViewParam<JobFilter>("jobStatus", "inProgress", value => filters.some(item => item.value === value));
  const [typeFilter, setTypeFilter] = useViewParam<string>("jobType", "all", value => value === "all" || typeFilters.includes(value));
  const [missingCostsOnly, setMissingCostsOnly] = useViewParam<boolean>("jobMissingCosts", false);
  const [lowMarginOnly, setLowMarginOnly] = useViewParam<boolean>("jobLowMargin", false);
  const [savedSortKey, setSortKey] = useViewParam<JobSortKey>("jobSort", "jobDate", value => value === "jobDate" || columns.some(column => column.key === value));
  const showStatus = filter !== "finished";
  const visibleColumns = columns.filter(column => showStatus || !["status", "deadline"].includes(column.key));
  const sortKey = visibleColumns.some(column => column.key === savedSortKey) ? savedSortKey : "jobDate";
  const colSpan = visibleColumns.length + 1;
  const [ascending, setAscending] = useViewParam<boolean>("jobAscending", false);
  const [page, setPage] = useViewParam<number>("jobPage", 1);
  const [pageSize, setPageSize] = useViewParam<number>("jobSize", 25, value => [10, 25, 50].includes(value));
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const result = useMemo(() => selectJobs(jobs, { query, filter, type: typeFilter, missingCostsOnly, lowMarginOnly, sortKey, direction: ascending ? 1 : -1, page, pageSize }), [jobs, query, filter, typeFilter, missingCostsOnly, lowMarginOnly, sortKey, ascending, page, pageSize]);
  const toggleSort = (key: JobSortKey) => {
    setSortKey(key);
    setAscending(sortKey !== key || !ascending);
    setPage(1);
  };
  return <div className="space-y-4">
    <div className="jobs-filter-row">
      <div className="flex flex-wrap items-center gap-x-3">
      <div role="group" aria-label="Filter jobs by status" className="jobs-status-tabs">
        {filters.map(item => <button key={item.value} type="button"
          aria-pressed={filter === item.value} onClick={() => { setFilter(item.value); setPage(1); }}
          className={`approval-tab jobs-status-tab ${filter === item.value ? "approval-tab-active" : ""}`}>
          {item.label}<span className="tabular-nums">{result.counts[item.value]}</span>
        </button>)}
      </div>
      <Button variant="secondary" size="sm" aria-pressed={lowMarginOnly}
        className="jobs-low-margin-toggle" onClick={() => { setLowMarginOnly(value => !value); setPage(1); }}>Low margin</Button>
      </div>
      <div className="jobs-filter-controls">
        <Button variant="ghost" size="sm" aria-pressed={sortKey === "jobDate"} onClick={() => {
          if (sortKey === "jobDate") toggleSort("jobDate");
          else { setSortKey("jobDate"); setAscending(false); setPage(1); }
        }}>
          Job date {sortKey === "jobDate" && (ascending ? <ChevronUp size={14} /> : <ChevronDown size={14} />)}
        </Button>
        <div className="jobs-type-select">
          <SelectField aria-label="Filter jobs by service type" value={typeFilter} onValueChange={value => { setTypeFilter(value); setPage(1); }}>
            <SelectOption value="all">All service types</SelectOption>
            {typeFilters.map(type => <SelectOption key={type} value={type}>{type}</SelectOption>)}
          </SelectField>
        </div>
        <div className="relative jobs-search">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-2.5 text-muted-foreground" />
          <input aria-label="Search jobs" placeholder="Search jobs or staff…" value={query}
            onChange={event => { setQuery(event.target.value); setPage(1); }}
            className="h-9 w-72 rounded-md border border-border bg-card pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
        </div>
      </div>
    </div>
    {(result.missingCostsCount > 0 || missingCostsOnly) && <div><Button variant="ghost" aria-pressed={missingCostsOnly} onClick={() => { setMissingCostsOnly(value => !value); setPage(1); }} className={`jobs-missing-toggle ${missingCostsOnly ? "jobs-missing-toggle-active" : ""}`}><span className="jobs-missing-dot" aria-hidden="true" />{result.missingCostsCount} jobs missing costs</Button></div>}
    <div className="jobs-table-scroll rounded-xl border border-border" role="region" aria-label="Jobs table" tabIndex={0}>
      <table className="jobs-table" data-status-columns={showStatus}>
        <caption className="sr-only">Job costing. Expand a job to inspect its cost breakdown.</caption>
        <colgroup>{visibleColumns.map(column => <col key={column.key} className={column.width && `jobs-${column.width}-column`} />)}<col className="jobs-actions-column" /></colgroup>
        <thead><tr>{visibleColumns.map(column => <th key={column.key} scope="col"
          aria-sort={sortKey === column.key ? ascending ? "ascending" : "descending" : "none"}>
          <Button variant="ghost" className={`h-9 w-full gap-1 px-0 text-xs text-muted-foreground ${column.numeric ? "justify-end" : "justify-start"}`}
            onClick={() => toggleSort(column.key)}>
            {column.label}{sortKey === column.key ? ascending ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" /> : <ArrowUpDown size={14} aria-hidden="true" className="opacity-50" />}
          </Button>
        </th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{result.rows.map((job, index) => {
          const id = jobId(job), isExpanded = expanded.has(job.jobCostId);
          const group = jobGroup(job.status);
          const inProgress = group === "inProgress";
          const dueDay = jobDueDate(job);
          const invoiceId = job.sale?.invoiceId || job.invoiceId;
          const invoiceParams = new URLSearchParams(search);
          invoiceParams.set("view", "daily-sales");
          if (invoiceId) invoiceParams.set("invoice", invoiceId);
          else invoiceParams.delete("invoice");
          invoiceParams.set("invoiceJob", job.jobCostId);
          const margin = jobMargin(job);
          const dateKey = result.dateKey;
          const day = dateKey === "deadline" ? jobDueDate(job) : recordDay(job.jobDate);
          const totals = dateKey ? result.dayTotals.get(day) : undefined;
          const previous = result.rows[index - 1];
          const startsGroup = dateKey && (!previous || day !== (dateKey === "deadline" ? jobDueDate(previous) : recordDay(previous.jobDate)));
          const detailsId = `job-breakdown-${encodeURIComponent(job.jobCostId)}`;
          return <Fragment key={job.jobCostId}>
            {startsGroup && totals && <tr className="record-day"><th colSpan={colSpan} scope="rowgroup">{recordDayLabel(day, false)} · {totals.count} {totals.count === 1 ? "job" : "jobs"} · {subtotalCurrency.format(totals.subtotal)}{index === 0 && result.continuedDay ? " · continued" : ""}</th></tr>}
            <tr>
              <td><div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" aria-expanded={isExpanded} aria-controls={detailsId} aria-label={`${isExpanded ? "Hide" : "Show"} cost breakdown for ${id}`}
                  onClick={() => setExpanded(current => { const next = new Set(current); if (next.has(job.jobCostId)) next.delete(job.jobCostId); else next.add(job.jobCostId); return next; })}>
                  {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </Button>
                <Tooltip><TooltipTrigger asChild>{group === "finished"
                  ? <Link className="job-id underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" to={`?${invoiceParams}`} state={state} aria-label={`View invoice for job ${id}`}>{id}</Link>
                  : <span className="job-id" tabIndex={0}>{id}</span>}</TooltipTrigger><TooltipContent>{id}</TooltipContent></Tooltip>
              </div></td>
              <td><span className="block truncate font-medium" title={job.clientName}>{job.clientName}</span></td>
              <td>{jobType(job)}</td>
              <td><span className="block truncate" title={job.staffName}>{job.staffName || "—"}</span></td>
              {showStatus && <td>{inProgress ? dueDay ? recordDayLabel(dueDay) : "—" : null}</td>}
              <td className="text-right">{currency(job.sellingPrice)}</td>
              <td className="text-right"><Cost value={job.totalCost} /></td>
              <td className={`text-right ${job.profit < 0 || isLowMargin(margin) ? "text-danger" : ""}`}>{currency(job.profit)}</td>
              <td className="text-right"><JobMarginPill margin={margin} /></td>
              {showStatus && <td>{inProgress && <StatusPill status={job.status} />}</td>}
              <td><div className="flex items-center gap-1">
                <div className="table-row-actions"><Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" aria-label={`Edit job ${id}`} onClick={() => onEdit(job)}><PenSquare size={16} /></Button></TooltipTrigger><TooltipContent>Edit job</TooltipContent></Tooltip>
                <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className="row-action-delete" aria-label={`Delete job ${id}`} onClick={() => onDelete(job)}><Trash2 size={16} /></Button></TooltipTrigger><TooltipContent>Delete job</TooltipContent></Tooltip></div>
                {job.status === "Pending" && canApprove(job) && <Button variant="secondary" size="sm" onClick={() => onApprove(job)}>Approve</Button>}
                {["Approved", "In Progress"].includes(job.status) && <Button variant="secondary" size="sm" onClick={() => onReady(job)}>Mark ready</Button>}
                {job.status === "Ready for Pickup" && <Button variant="secondary" size="sm" onClick={() => onFinish(job)}>Finish sale</Button>}
              </div></td>
            </tr>
            {isExpanded && <tr id={detailsId} className="jobs-breakdown-row"><td colSpan={colSpan}>
              <section aria-label={`Cost breakdown for ${id}`} className="jobs-breakdown-panel">
                <div className="jobs-breakdown-grid">
                  <section><h3>Materials</h3><dl><div><dt>Gold used</dt><dd>{job.goldUsed === 0 ? <span className="text-muted-foreground">—</span> : `${job.goldUsed.toFixed(2)} g`}</dd></div><div><dt>Gold scrap</dt><dd>{!job.goldScrap ? <span className="text-muted-foreground">—</span> : `${job.goldScrap.toFixed(2)} g`}</dd></div><div><dt>Gold price / g</dt><dd><Cost value={job.goldCostPerG} /></dd></div><div><dt>Gold cost</dt><dd><Cost value={job.goldCost} /></dd></div></dl></section>
                  <section><h3>Labor &amp; stone</h3><dl><div><dt>Labor</dt><dd><Cost value={job.laborCost} /></dd></div><div><dt>Stone</dt><dd><Cost value={job.stoneCost} /></dd></div><div><dt>Labor &amp; stone total</dt><dd><Cost value={job.laborCost + (job.stoneCost ?? 0)} /></dd></div></dl></section>
                </div>
                <div className="flex items-start gap-2">
                  <Button variant="secondary" size="sm" onClick={() => onEdit(job)}><PenSquare size={14} />Edit</Button>
                  {job.status === "Approved" && <Button variant="secondary" size="sm" onClick={() => onFinish(job)}>Finish sale</Button>}
                </div>
              </section>
            </td></tr>}
          </Fragment>;
        })}{!result.total && <tr><td colSpan={colSpan} className="py-12 text-center text-muted-foreground">No jobs match these filters.</td></tr>}</tbody>
      </table>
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
