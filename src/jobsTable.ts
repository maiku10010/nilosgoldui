import { recordDay } from './recordDay.ts';
import { formatInvoiceNumber } from "./invoiceNumber.ts";
export type JobFilter = 'all' | 'inProgress' | 'finished';
export type JobSortKey = 'jobId' | 'clientName' | 'empId' | 'staffName' | 'type' | 'sellingPrice' | 'totalCost' | 'profit' | 'marginPct' | 'status' | 'jobDate' | 'deadline';
export interface JobTableRecord {
  serviceType?: string;
  empId?: string;
  staffName?: string;
  jobDate?: string;
  deadline?: string;
  jobCostId: string; invoiceId: string; clientName: string; status: string;
  goldUsed: number; goldScrap?: number; goldCostPerG: number; goldCost: number; stoneCost: number | null; laborCost: number;
  sellingPrice: number; totalCost: number; profit: number; marginPct: number;
  sale?: { serviceType?: string; invoiceId?: string };
}
export const LOW_MARGIN_THRESHOLD = 30;
export const isLowMargin = (margin: number | null) => margin !== null && margin < LOW_MARGIN_THRESHOLD;
export const jobMargin = (job: JobTableRecord) => job.totalCost === 0 || job.sellingPrice <= 0 ? null : job.marginPct;
export const jobId = (job: Pick<JobTableRecord, "invoiceId" | "jobCostId">) => formatInvoiceNumber(job.invoiceId || job.jobCostId);
export function overdueDays(dueDay: string, today: string) {
  return dueDay && today ? Math.max(0, (Date.parse(today) - Date.parse(dueDay)) / 86_400_000) : 0;
}
export const jobDueDate = (job: JobTableRecord) => jobGroup(job.status) === "inProgress" ? recordDay(job.deadline) : "";
export const jobType = (job: JobTableRecord) => job.serviceType || job.sale?.serviceType || '—';
export function jobGroup(status: string): JobFilter {
  const normalized = status.replaceAll('_', ' ').toLowerCase();
  if (['finished', 'paid', 'released'].includes(normalized)) return 'finished';
  if (['pending', 'approved', 'in progress', 'ongoing', 'ready for pickup'].includes(normalized)) return 'inProgress';
  return 'all';
}
export function selectJobs<T extends JobTableRecord>(jobs: T[], options: {
  query: string; filter: JobFilter; sortKey: JobSortKey; direction: 1 | -1; page: number; pageSize: number; type?: string; date?: string; missingCostsOnly?: boolean; lowMarginOnly?: boolean;
}) {
  const query = options.query.trim().toLowerCase();
  const matching = jobs.filter(job => [jobId(job), job.invoiceId, job.jobCostId, job.clientName, jobType(job), job.empId ?? "", job.staffName ?? ""].some(value => value.toLowerCase().includes(query))
    && (!options.date || options.date === 'all' || recordDay(job.jobDate) === options.date)
    && (!options.type || options.type === 'all' || jobType(job).toLowerCase() === options.type.toLowerCase()));
  const missingCostsCount = matching.filter(job => job.totalCost === 0).length;
  const visibleJobs = matching.filter(job => (!options.missingCostsOnly || job.totalCost === 0) && (!options.lowMarginOnly || isLowMargin(jobMargin(job))));
  const counts = { all: visibleJobs.length, inProgress: 0, finished: 0 };
  for (const job of visibleJobs) { const group = jobGroup(job.status); if (group !== 'all') counts[group]++; }
  const value = (job: T): string | number | null => options.sortKey === 'jobId' ? jobId(job)
    : options.sortKey === 'type' ? jobType(job)
    : options.sortKey === 'staffName' ? job.staffName ?? null
    : options.sortKey === 'marginPct' ? jobMargin(job)
    : options.sortKey === 'deadline' ? jobDueDate(job) || null
    : options.sortKey === 'jobDate' ? recordDay(job.jobDate) || null : job[options.sortKey] ?? null;
  const sorted = visibleJobs.filter(job => options.filter === 'all' || jobGroup(job.status) === options.filter).sort((a, b) => {
    const left = value(a), right = value(b);
    // Keep missing values last in either direction.
    if (left === null || right === null) return left === right ? jobId(a).localeCompare(jobId(b), "en", { numeric: true }) : left === null ? 1 : -1;
    const order = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), 'en', { numeric: true, sensitivity: 'base' });
    return order * options.direction || jobId(a).localeCompare(jobId(b), 'en', { numeric: true });
  });
  const pageCount = Math.max(1, Math.ceil(sorted.length / options.pageSize));
  const page = Math.max(1, Math.min(options.page, pageCount));
  const start = (page - 1) * options.pageSize;
  const dateKey = options.sortKey === 'jobDate' || options.sortKey === 'deadline' ? options.sortKey : null;
  const dayFor = (job: T) => dateKey === "deadline" ? jobDueDate(job) : recordDay(job.jobDate);
  const dayTotals = new Map<string, { count: number; subtotal: number }>();
  if (dateKey) for (const job of sorted) {
    const day = dayFor(job);
    const totals = dayTotals.get(day) ?? { count: 0, subtotal: 0 };
    totals.count++;
    totals.subtotal += job.sellingPrice;
    dayTotals.set(day, totals);
  }
  const continuedDay = dateKey !== null && start > 0 && dayFor(sorted[start - 1]) === dayFor(sorted[start]);
  return { rows: sorted.slice(start, start + options.pageSize), continuedDay, dateKey, dayTotals, counts, missingCostsCount, total: sorted.length, page, pageCount, start };
}
