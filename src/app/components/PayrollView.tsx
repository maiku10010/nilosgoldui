import { useViewParam } from "../viewState";
import { ChevronDown } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { CurrencyInput } from "./CurrencyInput";
import { PageHeader } from "./PageHeader";

const statuses = ["Unpaid", "Paid", "Cash Advance"] as const;
type Status = typeof statuses[number];
type Advance = { id: string; date: string; amount: string };
type EmployeePayroll = {
  empId: string; empName: string; status: Status;
  gross: string; commission?: string; deduction: string; net: string;
  dailyRate: string | null; daysWorked: string | null;
  jobs: { invoiceId: string; jobCostId?: string; date: string; itemName: string; laborCost: string; commission?: string }[];
  advances: Advance[]; deductions: Advance[];
};

type DailyPay = { dailyRate: string; daysWorked: string };

const money = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const manilaToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Manila", dateStyle: "short" }).format(new Date());
const payrollDate = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "UTC" });
const formatPayrollDate = (value: string) => {
  const date = new Date(value.slice(0, 10) + "T00:00:00Z");
  return Number.isNaN(date.getTime()) ? "Date unavailable" : payrollDate.format(date);
};
const field = "h-9 rounded-md border border-input bg-background px-3 text-sm";

export function PayrollView({ baseUrl, apiFetch, legacy, onExpenseChange }: {
  baseUrl: string; apiFetch: typeof fetch; legacy: ReactNode;
  onExpenseChange: (change: {
    expense?: { expenseId: string; expDate: string; category: string; description: string; amount: string } | null;
    removedExpenseId?: string;
  }) => void;
}) {
  const currentYear = Number(manilaToday().slice(0, 4));
  const [month, setMonth] = useViewParam("payrollMonth", manilaToday().slice(0, 7), value =>
    /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && Number(value.slice(0, 4)) >= currentYear - 28 && Number(value.slice(0, 4)) <= currentYear + 1);
  const [showLegacy, setShowLegacy] = useViewParam<boolean>("payrollLedger", false);
  const [records, setRecords] = useState<EmployeePayroll[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    if (showLegacy) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiFetch(`${baseUrl}/payroll?month=${month}`, { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setRecords(data);
      })
      .catch(() => { if (!controller.signal.aborted) setError("Payroll could not be loaded."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [apiFetch, baseUrl, month, revision, showLegacy]);

  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5));
  return <div className="space-y-4">
    {showLegacy ? <Button variant="secondary" onClick={() => { setLoading(true); setShowLegacy(false); }}>Back to monthly payroll</Button> : <PageHeader title="Payroll" description="Review labor earnings by sale and record monthly payroll." action={
      <Button variant="secondary" onClick={() => setShowLegacy(true)}>
        Payment ledger
      </Button>
    } />}
    {showLegacy ? legacy : <>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">Month
          <select className={field} value={monthNumber} onChange={event => { setLoading(true); setMonth(`${year}-${event.target.value.padStart(2, "0")}`); }}>
            {Array.from({ length: 12 }, (_, index) => <option key={index} value={index + 1}>{new Date(2000, index, 1).toLocaleString("en-PH", { month: "long" })}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Year
          <select className={field} value={year} onChange={event => { setLoading(true); setMonth(`${event.target.value}-${month.slice(5)}`); }}>
            {Array.from({ length: 30 }, (_, index) => currentYear + 1 - index).map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
      </div>
      {loading ? <p role="status" className="text-sm text-muted-foreground">Loading payroll records…</p>
        : error ? <div role="alert" className="flex items-center gap-3 text-sm">{error}<Button variant="secondary" onClick={refresh}>Retry</Button></div>
        : records.length ? records.map(record => <PayrollEmployee key={`${month}:${record.empId}`} record={record} month={month} save={async (method, payload) => {
          const response = await apiFetch(`${baseUrl}/payroll/${encodeURIComponent(record.empId)}/${month}`, {
            method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
          });
          if (!response.ok) throw new Error((await response.json()).error ?? "Payroll could not be saved.");
          if (method === "PUT") onExpenseChange(await response.json());
          refresh();
        }} />) : <p className="text-sm text-muted-foreground">No active employees.</p>}
    </>}
  </div>;
}

function PayrollEmployee({ record, month, save }: {
  record: EmployeePayroll; month: string;
  save: (method: "PUT" | "PATCH", payload: { status: Status; advance?: Advance } | { dailyPay: DailyPay | null }) => Promise<void>;
}) {
  const [status, setStatus] = useState<Status>(record.status);
  const [daily, setDaily] = useState(record.dailyRate != null);
  const [dailyRate, setDailyRate] = useState(record.dailyRate ?? "");
  const [daysWorked, setDaysWorked] = useState(record.daysWorked ?? "");
  const [basisError, setBasisError] = useState("");
  const [savingBasis, setSavingBasis] = useState(false);
  const maxDays = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const basisChanged = daily !== (record.dailyRate != null) || (daily && (
    Number(dailyRate) !== Number(record.dailyRate) || Number(daysWorked) !== Number(record.daysWorked)
  ));
  const validDailyPay = dailyRate.trim() && Number(dailyRate) > 0 && Number(dailyRate) < 1e10
    && daysWorked.trim() && Number(daysWorked) >= 0 && Number(daysWorked) <= maxDays;
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => manilaToday().startsWith(month) ? manilaToday() : month + "-01");
  const [advanceId, setAdvanceId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const advanceSelected = status === "Cash Advance";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const id = advanceSelected ? advanceId || crypto.randomUUID() : "";
    setAdvanceId(id);
    try {
      await save("PUT", { status, ...(advanceSelected ? { advance: { id, date, amount: Number(amount).toFixed(2) } } : {}) });
      setAmount("");
      setAdvanceId("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Payroll could not be saved.");
    } finally {
      setPending(false);
    }
  };

  const savePayBasis = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || savingBasis || !basisChanged || (daily && !validDailyPay)) return;
    setSavingBasis(true);
    setBasisError("");
    try {
      await save("PATCH", { dailyPay: daily ? { dailyRate: Number(dailyRate).toFixed(2), daysWorked: Number(daysWorked).toFixed(2) } : null });
    } catch (error) {
      setBasisError(error instanceof Error ? error.message : "Pay basis could not be saved.");
    } finally {
      setSavingBasis(false);
    }
  };

  const totalLines = [["Gross pay", record.gross], ["Previous Month Cash Advance Deduction", record.deduction], ["Net payable", record.net]];
  return <details className="group rounded-xl border border-border bg-card">
    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 rounded-[inherit] p-4 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
      <span className="min-w-0">
        <span className="block break-words font-semibold">{record.empName}</span>
        <span className="block text-xs text-muted-foreground">{record.empId} · {record.dailyRate != null ? "Daily rate" : "Sales labor"}</span>
      </span>
      <span className="flex flex-wrap items-center gap-3">
        <span className="rounded-md bg-muted px-2 py-1 text-xs">{record.status}</span>
        <span className="text-sm font-medium tabular-nums"><span className="sr-only">Net payable </span>{money.format(Number(record.net))}</span>
        <ChevronDown size={16} aria-hidden="true" className="text-muted-foreground group-open:rotate-180" />
      </span>
    </summary>
    <div className="space-y-4 border-t border-border p-4">
      <form onSubmit={savePayBasis} className="space-y-2">
        <fieldset disabled={pending || savingBasis || record.status === "Paid"} className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">Pay basis
            <select className={field} value={daily ? "daily" : "sales"} onChange={event => { setDaily(event.target.value === "daily"); setBasisError(""); }}>
              <option value="sales">Sales labor</option>
              <option value="daily">Daily rate</option>
            </select>
          </label>
          {daily && <>
            <label className="grid gap-1 text-sm">Daily rate
              <CurrencyInput className={`${field} w-36`} value={dailyRate} onChange={setDailyRate} required />
            </label>
            <label className="grid gap-1 text-sm">Days worked
              <Input className="w-28" type="number" min="0" max={maxDays} step="0.01" value={daysWorked} onChange={event => setDaysWorked(event.target.value)} required />
            </label>
          </>}
          <Button type="submit" variant="secondary" disabled={!basisChanged || (daily && !validDailyPay)}>{savingBasis ? "Saving…" : "Save pay basis"}</Button>
        </fieldset>
        {basisError && <p role="alert" className="text-sm text-danger">{basisError}</p>}
      </form>
      {record.dailyRate != null && <p className="text-sm text-muted-foreground">{money.format(Number(record.dailyRate))} per day × {record.daysWorked} days worked</p>}
      {record.jobs.length ? <ul className="divide-y divide-border border-y border-border text-sm" aria-label="Assigned sales">
        {record.jobs.map(job => <li key={job.invoiceId} className="flex justify-between gap-3 py-2">
          <div><div>{job.itemName}</div><div className="text-xs text-muted-foreground">{job.invoiceId} · {job.date}</div></div>
          <div className="shrink-0 text-right tabular-nums">{money.format(Number(job.laborCost))}{Number(job.commission) > 0 && <div className="text-xs text-muted-foreground">Commission {money.format(Number(job.commission))}</div>}</div>
        </li>)}
      </ul> : <p className="text-sm text-muted-foreground">No assigned sales this month.</p>}
      {Number(record.commission) > 0 && <p className="text-sm text-muted-foreground">Gold commission included in gross pay {money.format(Number(record.commission))}</p>}
      <dl className="space-y-2 text-sm">
        {totalLines.map(([label, value], index) => <div key={label} className={`flex justify-between gap-3 ${index === 2 ? "border-t border-border pt-2 font-semibold" : ""}`}>
          <dt>{label}</dt><dd className="shrink-0 tabular-nums">{money.format(index === 1 && Number(value) ? -Number(value) : Number(value))}</dd>
        </div>)}
      </dl>
      {record.advances.length > 0 && <div className="text-sm">
        <h3 className="font-medium">Cash advances recorded this month</h3>
        <ul className="mt-1 space-y-1 text-muted-foreground">{record.advances.map(advance => <li key={advance.id} className="flex justify-between gap-3"><span>{formatPayrollDate(advance.date)}</span><span>{money.format(Number(advance.amount))}</span></li>)}</ul>
      </div>}
      <form onSubmit={submit} className="space-y-2 border-t border-border pt-3">
        <fieldset disabled={pending || savingBasis} className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">Payroll status
            <select className={field} value={status} onChange={event => setStatus(event.target.value as Status)}>
              {statuses.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          {advanceSelected && <>
            <label className="grid gap-1 text-sm">Advance amount
              <CurrencyInput className={`${field} w-36`} value={amount} onChange={value => { setAmount(value); if (Number(value) !== Number(amount)) setAdvanceId(""); }} required />
            </label>
            <label className="grid gap-1 text-sm">Advance date
              <Input type="date" value={date} min={month + "-01"} max={manilaToday()} onChange={event => { setDate(event.target.value); setAdvanceId(""); }} required />
            </label>
          </>}
          <Button type="submit" disabled={pending || (basisChanged && status === "Paid") || (advanceSelected ? Number(amount) <= 0 : status === record.status)}>
            {pending ? "Saving…" : advanceSelected ? "Record cash advance" : "Save status"}
          </Button>
        </fieldset>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </form>
    </div>
  </details>;
}
