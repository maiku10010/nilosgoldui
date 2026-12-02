import { Fragment, useMemo, useState } from "react";
import { Link, useLocation } from "react-router";
import { ArrowUpDown, ChevronDown, ChevronRight, ChevronUp, ListFilter, PenSquare, Search, Trash2 } from "lucide-react";
import { jobDueDate, jobGroup, jobId, jobMargin, jobType, overdueDays, selectJobs, type JobFilter, type JobSortKey, type JobTableRecord } from "../../jobsTable";
import { recordDay, recordDayLabel } from "../../recordDay";
import { useSearchText, useViewParam } from "../viewState";
import { JobMarginPill } from "./JobMarginPill";
import { StatusPill } from "./StatusPill";
import { Button } from "./ui/button";
import { SelectField, SelectOption } from "./ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

const pesos = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const subtotal = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", trailingZeroDisplay: "stripIfInteger" });
const columns: { label: string; key: JobSortKey; width?: string; numeric?: boolean }[] = [
  { label: "Job ID", key: "jobId", width: "id" }, { label: "Client", key: "clientName", width: "client" },
  { label: "Service type", key: "type", width: "type" }, { label: "Staff", key: "staffName", width: "staff" },
  { label: "Due", key: "deadline", width: "due" }, { label: "Selling price", key: "sellingPrice", numeric: true },
  { label: "Total cost", key: "totalCost", numeric: true }, { label: "Profit", key: "profit", numeric: true },
  { label: "Margin", key: "marginPct", width: "margin", numeric: true }, { label: "Status", key: "status", width: "status" },
];
const filters: { label: string; value: JobFilter }[] = [
  { label: "In progress", value: "inProgress" }, { label: "All", value: "all" }, { label: "Finished", value: "finished" },
];
const typeFilters = ["Repair", "Custom", "Cleaning", "Resize"];
const pageSizes = [10, 25, 50];

function Cost({ value }: { value: number | null }) {
  return value ? pesos.format(value) : <span className="text-muted-foreground">—</span>;
}

export function JobsTable<T extends JobTableRecord>({ jobs, onEdit, onDelete, onApprove, canApprove, onReady, onFinish }: {
  jobs: T[]; onEdit: (job: T) => void; onDelete: (job: T) => void; canApprove: (job: T) => boolean;
  onApprove: (job: T) => void; onReady: (job: T) => void; onFinish: (job: T) => void;
}) {
  const { search, state } = useLocation();
  const [query, setQuery] = useSearchText("jobSearch");
  const [filter, setFilter] = useViewParam<JobFilter>("jobStatus", "inProgress", value => filters.some(item => item.value === value));
  const dates = useMemo(() => [...new Set(jobs.map(job => recordDay(job.jobDate)).filter(Boolean))].sort().reverse(), [jobs]);
  const [date, setDate] = useViewParam("jobDate", "all", value => value === "all" || dates.includes(value));
  const [type, setType] = useViewParam("jobType", "all", value => value === "all" || typeFilters.includes(value));
  const [missingCostsOnly, setMissingCostsOnly] = useViewParam("jobMissingCosts", false);
  const [lowMarginOnly, setLowMarginOnly] = useViewParam("jobLowMargin", false);
  const [savedSort, setSort] = useViewParam<JobSortKey>("jobSort", "jobDate", value => value === "jobDate" || columns.some(column => column.key === value));
  const [ascending, setAscending] = useViewParam("jobAscending", false);
  const [page, setPage] = useViewParam("jobPage", 1);
  const [pageSize, setPageSize] = useViewParam("jobSize", 25, value => pageSizes.includes(value));
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const showStatus = filter !== "finished";
  const visibleColumns = columns.filter(column => showStatus || (column.key !== "status" && column.key !== "deadline"));
  const sortKey = visibleColumns.some(column => column.key === savedSort) ? savedSort : "jobDate";
  const colSpan = visibleColumns.length + 1;
  const result = useMemo(() => selectJobs(jobs, { query, filter, type, date, missingCostsOnly, lowMarginOnly, sortKey, direction: ascending ? 1 : -1, page, pageSize }),
    [jobs, query, filter, type, date, missingCostsOnly, lowMarginOnly, sortKey, ascending, page, pageSize]);
  const today = recordDay(new Date().toISOString());
  const groupDay = (job: T) => result.dateKey === "deadline" ? jobDueDate(job) : recordDay(job.jobDate);

  return <div className="space-y-4">
    <div className="jobs-filter-row">
      <div className="flex flex-wrap items-center gap-x-3">
        <div role="group" aria-label="Filter jobs by status" className="jobs-status-tabs">
          {filters.map(item => <button key={item.value} type="button" aria-pressed={filter === item.value}
            onClick={() => { setFilter(item.value); setPage(1); }}
            className={`approval-tab jobs-status-tab ${filter === item.value ? "approval-tab-active" : ""}`}>
            {item.label}<span className="tabular-nums">{result.counts[item.value]}</span>
          </button>)}
        </div>
        <Button variant="ghost" size="sm" className="jobs-low-margin-toggle" aria-pressed={lowMarginOnly}
          onClick={() => { setLowMarginOnly(value => !value); setPage(1); }}><ListFilter size={14} aria-hidden="true" />Low margin</Button>
      </div>
      <div className="jobs-filter-controls">
        <SelectField aria-label="Filter jobs by date" value={date} onValueChange={value => {
          setDate(value); setSort("jobDate"); setAscending(false); setPage(1);
        }}>
          <SelectOption value="all">All dates</SelectOption>
          {dates.map(day => <SelectOption key={day} value={day}>{recordDayLabel(day)}</SelectOption>)}
        </SelectField>
        <SelectField aria-label="Filter jobs by service type" value={type} onValueChange={value => { setType(value); setPage(1); }}>
          <SelectOption value="all">All service types</SelectOption>
          {typeFilters.map(option => <SelectOption key={option} value={option}>{option}</SelectOption>)}
        </SelectField>
        <div className="relative jobs-search">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-2.5 text-muted-foreground" />
          <input aria-label="Search jobs" placeholder="Search jobs or staff…" value={query}
            onChange={event => { setQuery(event.target.value); setPage(1); }}
            className="h-9 w-72 max-w-full rounded-md border border-border bg-card pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
        </div>
      </div>
    </div>
    {(result.missingCostsCount > 0 || missingCostsOnly) && <Button variant="ghost" aria-pressed={missingCostsOnly}
      onClick={() => { setMissingCostsOnly(value => !value); setPage(1); }}
      className={`jobs-missing-toggle ${missingCostsOnly ? "jobs-missing-toggle-active" : ""}`}>
      <span className="jobs-missing-dot" aria-hidden="true" />{result.missingCostsCount} jobs missing costs
    </Button>}
    <div className="jobs-table-scroll rounded-xl border border-border" role="region" aria-label="Jobs table" tabIndex={0}>
      <table className="jobs-table" data-status-columns={showStatus}>
        <caption className="sr-only">Job costing. Expand a job to inspect its cost breakdown.</caption>
        <colgroup>{visibleColumns.map(column => <col key={column.key} className={column.width && `jobs-${column.width}-column`} />)}<col className="jobs-actions-column" /></colgroup>
        <thead><tr>{visibleColumns.map(column => <th key={column.key} scope="col"
          aria-sort={sortKey === column.key ? ascending ? "ascending" : "descending" : "none"}>
          <Button variant="ghost" className={`h-9 w-full gap-1 px-0 text-xs text-muted-foreground ${column.numeric ? "justify-end" : "justify-start"}`}
            onClick={() => { setSort(column.key); setAscending(sortKey !== column.key || !ascending); setPage(1); }}>
            {column.label}{sortKey === column.key ? ascending ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" /> : <ArrowUpDown size={14} aria-hidden="true" className="opacity-50" />}
          </Button>
        </th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{result.rows.map((job, index) => {
          const id = jobId(job);
          const isExpanded = expanded.has(job.jobCostId);
          const detailsId = `job-breakdown-${encodeURIComponent(job.jobCostId)}`;
          const group = jobGroup(job.status);
          const active = group === "inProgress";
          const ready = job.status === "Ready for Pickup";
          const dueDay = jobDueDate(job);
          const overdue = overdueDays(dueDay, today);
          const day = groupDay(job);
          const totals = result.dateKey && (index === 0 || day !== groupDay(result.rows[index - 1])) ? result.dayTotals.get(day) : undefined;
          const invoiceParams = new URLSearchParams(search);
          invoiceParams.set("view", "daily-sales");
          const invoiceId = job.sale?.invoiceId || job.invoiceId;
          if (invoiceId) invoiceParams.set("invoice", invoiceId);
          else invoiceParams.delete("invoice");
          invoiceParams.set("invoiceJob", job.jobCostId);
          return <Fragment key={job.jobCostId}>
            {totals && <tr className="record-day"><th colSpan={colSpan} scope="rowgroup">{recordDayLabel(day, false)} · {totals.count} {totals.count === 1 ? "job" : "jobs"} · {subtotal.format(totals.subtotal)}{index === 0 && result.continuedDay ? " · continued" : ""}</th></tr>}
            <tr>
              <td><div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" aria-expanded={isExpanded} aria-controls={isExpanded ? detailsId : undefined} aria-label={`${isExpanded ? "Hide" : "Show"} cost breakdown for ${id}`}
                  onClick={() => setExpanded(current => {
                    const next = new Set(current);
                    if (next.has(job.jobCostId)) next.delete(job.jobCostId);
                    else next.add(job.jobCostId);
                    return next;
                  })}>{isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</Button>
                <Tooltip><TooltipTrigger asChild>{group === "finished"
                  ? <Link className="job-id underline underline-offset-2" to={`?${invoiceParams}`} state={state} aria-label={`View invoice for job ${id}`}>{id}</Link>
                  : <span className="job-id" tabIndex={0}>{id}</span>}</TooltipTrigger><TooltipContent>{id}</TooltipContent></Tooltip>
              </div></td>
              <td><span className="block truncate font-medium" title={job.clientName}>{job.clientName}</span></td>
              <td>{jobType(job)}</td>
              <td><span className="block truncate" title={job.staffName}>{job.staffName || "—"}</span></td>
              {showStatus && <td>{active && (dueDay ? <div className={overdue ? "text-danger" : undefined}>
                <time dateTime={dueDay}>{recordDayLabel(dueDay, false)}</time>
                {overdue > 0 && <div className="text-[11px]">{overdue} {overdue === 1 ? "day" : "days"} overdue</div>}
              </div> : <span className="text-muted-foreground">No due date</span>)}</td>}
              <td className="text-right">{pesos.format(job.sellingPrice)}</td>
              <td className="text-right"><Cost value={job.totalCost} /></td>
              <td className={`text-right ${job.profit < 0 ? "text-danger" : ""}`}>{pesos.format(job.profit)}</td>
              <td className="text-right"><JobMarginPill margin={jobMargin(job)} /></td>
              {showStatus && <td>{active && <StatusPill status={ready ? "Ready" : job.status} tone={job.status === "Pending" ? "neutral" : "info"} />}</td>}
              <td><div className="flex items-center justify-end gap-1">
                {job.status === "Pending" && canApprove(job) && <Button variant="secondary" size="sm" onClick={() => onApprove(job)}>Approve</Button>}
                {["Approved", "In Progress", "Ongoing"].includes(job.status) && <Button variant="ghost" className="jobs-mark-ready" size="sm" onClick={() => onReady(job)}>Mark ready</Button>}
                {ready && !isExpanded && <Button variant="secondary" size="sm" onClick={() => onFinish(job)}>Finish sale</Button>}
                <div className="table-row-actions"><Tooltip><TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="row-action-delete" aria-label={`Delete job ${id}`} onClick={() => onDelete(job)}><Trash2 size={16} /></Button>
                </TooltipTrigger><TooltipContent>Delete job</TooltipContent></Tooltip></div>
              </div></td>
            </tr>
            {isExpanded && <tr id={detailsId} className="jobs-breakdown-row"><td colSpan={colSpan}>
              <section aria-label={`Cost breakdown for ${id}`} className="jobs-breakdown-panel">
                <h2 className="jobs-breakdown-title">Cost breakdown</h2>
                <div className="jobs-breakdown-grid">
                  <section><h3>Materials</h3><dl>
                    <div><dt>Gold used</dt><dd>{job.goldUsed ? `${job.goldUsed.toFixed(2)} g` : "—"}</dd></div>
                    <div><dt>Gold scrap</dt><dd>{job.goldScrap ? `${job.goldScrap.toFixed(2)} g` : "—"}</dd></div>
                    <div><dt>Gold price / g</dt><dd><Cost value={job.goldCostPerG} /></dd></div>
                    <div><dt>Gold cost</dt><dd><Cost value={job.goldCost} /></dd></div>
                  </dl></section>
                  <section><h3>Labor &amp; stone</h3><dl>
                    <div><dt>Labor</dt><dd><Cost value={job.laborCost} /></dd></div>
                    <div><dt>Stone</dt><dd><Cost value={job.stoneCost} /></dd></div>
                    <div><dt>Labor &amp; stone total</dt><dd><Cost value={job.laborCost + (job.stoneCost ?? 0)} /></dd></div>
                  </dl></section>
                </div>
                <div className="jobs-breakdown-actions flex items-center justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={() => onEdit(job)}><PenSquare size={14} />Edit</Button>
                  {ready && <Button variant="primary" size="sm" onClick={() => onFinish(job)}>Finish sale</Button>}
                </div>
              </section>
            </td></tr>}
          </Fragment>;
        })}{!result.total && <tr><td colSpan={colSpan} className="py-12 text-center text-muted-foreground">No jobs match these filters.</td></tr>}</tbody>
      </table>
    </div>
    {result.pageCount > 1 && <div className="jobs-pagination flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted-foreground">
      <p role="status" aria-live="polite">{result.start + 1}–{result.start + result.rows.length} of {result.total} jobs</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">Rows per page
          <SelectField className="w-auto" aria-label="Rows per page" value={pageSize} onValueChange={value => { setPageSize(Number(value)); setPage(1); }}>
            {pageSizes.map(size => <SelectOption key={size} value={size}>{size}</SelectOption>)}
          </SelectField>
        </div>
        <nav aria-label="Jobs pagination" className="flex shrink-0 items-center gap-2 whitespace-nowrap">
          <Button variant="secondary" size="sm" disabled={result.page === 1} onClick={() => setPage(result.page - 1)}>Previous</Button>
          <span>Page {result.page} of {result.pageCount}</span>
          <Button variant="secondary" size="sm" disabled={result.page === result.pageCount} onClick={() => setPage(result.page + 1)}>Next</Button>
        </nav>
      </div>
    </div>}
  </div>;
}
