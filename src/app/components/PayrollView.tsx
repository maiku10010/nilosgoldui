import { formatInvoiceNumber } from "../../invoiceNumber";
import { recordDayLabel } from "../../recordDay";
import { StatusPill } from "./StatusPill";
import { SelectField, SelectOption } from "./ui/select";
import { useViewParam } from "../viewState";
import { ArrowLeft, ChevronDown, ReceiptText } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { CurrencyInput } from "./CurrencyInput";
import { PageHeader } from "./PageHeader";
import "./payroll.css";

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
const field = "payroll-field";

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
  const [loaded, setLoaded] = useState<{ month: string; records: EmployeePayroll[] }>();
  const records = loaded?.month === month ? loaded.records : [];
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
        if (!controller.signal.aborted) setLoaded({ month, records: data });
      })
      .catch(() => { if (!controller.signal.aborted) setError("Payroll could not be loaded."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [apiFetch, baseUrl, month, revision, showLegacy]);

  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5));
  return <div className="payroll-view space-y-5">
    {showLegacy ? <Button variant="secondary" onClick={() => { setLoading(true); setShowLegacy(false); }}><ArrowLeft size={16} aria-hidden="true" />Monthly payroll</Button> : <PageHeader title="Payroll" description="Review earnings, cash advances, and monthly payments." action={
      <Button variant="secondary" onClick={() => setShowLegacy(true)}>
        <ReceiptText size={16} aria-hidden="true" />Payment ledger
      </Button>
    } />}
    {showLegacy ? legacy : <>
      <div className="payroll-period">
        <label className="grid gap-1 text-sm">Month
          <SelectField aria-label="Month" value={monthNumber} onValueChange={value => { setLoading(true); setMonth(`${year}-${value.padStart(2, "0")}`); }}>
            {Array.from({ length: 12 }, (_, index) => <SelectOption key={index} value={index + 1}>{new Date(2000, index, 1).toLocaleString("en-PH", { month: "long" })}</SelectOption>)}
          </SelectField>
        </label>
        <label className="grid gap-1 text-sm">Year
          <SelectField aria-label="Year" value={year} onValueChange={value => { setLoading(true); setMonth(`${value}-${month.slice(5)}`); }}>
            {Array.from({ length: 30 }, (_, index) => currentYear + 1 - index).map(value => <SelectOption key={value} value={value}>{value}</SelectOption>)}
          </SelectField>
        </label>
      </div>
      {loading && <p role="status" className="sr-only">{records.length ? "Updating payroll records" : "Loading payroll records"}</p>}
      {error && <div role="alert" className="payroll-message">{error}<Button variant="secondary" onClick={refresh}>Retry</Button></div>}
      {loading && !records.length && <div className="payroll-message" aria-hidden="true">Loading payroll records…</div>}
      {!loading && !error && !records.length && <div className="payroll-message">No active employees.</div>}
      {records.length > 0 && <section className="payroll-list" aria-label="Employee payroll" aria-busy={loading}>
        {records.map(record => <PayrollEmployee key={`${month}:${record.empId}`} record={record} month={month} save={async (method, payload) => {
          const response = await apiFetch(`${baseUrl}/payroll/${encodeURIComponent(record.empId)}/${month}`, {
            method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
          });
          if (!response.ok) throw new Error((await response.json()).error ?? "Payroll could not be saved.");
          if (method === "PUT") onExpenseChange(await response.json());
          refresh();
        }} />)}
      </section>}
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
  const lastDay = month + "-" + String(maxDays).padStart(2, "0");
  const maxAdvanceDate = manilaToday() < lastDay ? manilaToday() : lastDay;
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

  const totalLines = [["Gross pay", record.gross], ["Prior-month advance deduction", record.deduction], ["Net payable", record.net]];
  return <details className="payroll-employee">
    <summary className="payroll-summary">
      <span className="min-w-0">
        <span className="block break-words font-semibold">{record.empName}</span>
        <span className="block text-xs text-muted-foreground">{record.dailyRate != null ? "Daily rate" : "Sales labor"}</span>
      </span>
      <StatusPill status={record.status} />
      <span className="payroll-net tabular-nums">
        <span className="block text-xs font-normal text-muted-foreground">Net payable</span>
        {money.format(Number(record.net))}
      </span>
      <span className="payroll-disclosure"><ChevronDown size={16} aria-hidden="true" /></span>
    </summary>
    <div className="payroll-details">
      <section className="payroll-panel payroll-breakdown" aria-label="Earnings breakdown">
      <h3 className="payroll-heading">Earnings breakdown</h3>
      <dl className="space-y-2 text-sm">
        {totalLines.map(([label, value], index) => <div key={label} className={index === 2 ? "payroll-total" : "payroll-line"}>
          <dt>{label}</dt><dd className="tabular-nums">{money.format(index === 1 ? -Math.abs(Number(value)) || 0 : Number(value))}</dd>
        </div>)}
      </dl>
      {Number(record.commission) > 0 && <p className="text-xs text-muted-foreground">Gross pay includes {money.format(Number(record.commission))} in gold commission.</p>}
      </section>
      <form onSubmit={savePayBasis} className="payroll-panel">
        <h3 className="payroll-heading">Pay basis</h3>
        <fieldset disabled={pending || savingBasis || record.status === "Paid"} className="payroll-form-fields">
          <label className="grid gap-1 text-sm">Pay basis
            <SelectField aria-label="Pay basis" value={daily ? "daily" : "sales"} onValueChange={value => { setDaily(value === "daily"); setBasisError(""); }}>
              <SelectOption value="sales">Sales labor</SelectOption>
              <SelectOption value="daily">Daily rate</SelectOption>
            </SelectField>
          </label>
          {daily && <>
            <label className="grid gap-1 text-sm">Daily rate
              <CurrencyInput className={`${field} w-36`} value={dailyRate} onChange={setDailyRate} required />
            </label>
            <label className="grid gap-1 text-sm">Days worked
              <Input className={field} type="number" min="0" max={maxDays} step="0.01" value={daysWorked} onChange={event => setDaysWorked(event.target.value)} required />
            </label>
          </>}
          <Button type="submit" variant="secondary" disabled={!basisChanged || (daily && !validDailyPay)}>{savingBasis ? "Saving…" : "Save pay basis"}</Button>
        </fieldset>
        {basisError && <p role="alert" className="text-sm text-danger">{basisError}</p>}
        {record.status === "Paid" && <p className="text-xs text-muted-foreground">Set payroll to Unpaid to edit the pay basis.</p>}
      </form>
      <section className="payroll-panel">
      <h3 className="payroll-heading">Activity</h3>
      {record.dailyRate != null && <p className="text-sm text-muted-foreground">{money.format(Number(record.dailyRate))} per day × {record.daysWorked} days worked</p>}
      {record.jobs.length ? <ul className="payroll-entries text-sm" aria-label="Assigned sales">
        {record.jobs.map(job => <li key={job.invoiceId} className="flex justify-between gap-3 py-2">
          <div><div>{job.itemName}</div><div className="text-xs text-muted-foreground">{formatInvoiceNumber(job.invoiceId)} · {recordDayLabel(job.date)}</div></div>
          <div className="shrink-0 text-right tabular-nums">{money.format(Number(job.laborCost))}{Number(job.commission) > 0 && <div className="text-xs text-muted-foreground">Commission {money.format(Number(job.commission))}</div>}</div>
        </li>)}
      </ul> : <p className="text-sm text-muted-foreground">No assigned sales this month.</p>}
      {record.advances.length > 0 && <div className="text-sm">
        <h3 className="font-medium">Cash advances recorded this month</h3>
        <ul className="mt-1 space-y-1 text-muted-foreground">{record.advances.map(advance => <li key={advance.id} className="flex justify-between gap-3"><span>{formatPayrollDate(advance.date)}</span><span>{money.format(Number(advance.amount))}</span></li>)}</ul>
      </div>}
      </section>
      <form onSubmit={submit} className="payroll-panel">
        <h3 className="payroll-heading">Payment</h3>
        <fieldset disabled={pending || savingBasis} className="payroll-form-fields">
          <label className="grid gap-1 text-sm">Payroll status
            <SelectField aria-label="Status" value={status} onValueChange={value => setStatus(value as Status)}>
              {statuses.map(value => <SelectOption key={value} value={value}>{value}</SelectOption>)}
            </SelectField>
          </label>
          {advanceSelected && <>
            <label className="grid gap-1 text-sm">Advance amount
              <CurrencyInput className={`${field} w-36`} value={amount} onChange={value => { setAmount(value); if (Number(value) !== Number(amount)) setAdvanceId(""); }} required />
            </label>
            <label className="grid gap-1 text-sm">Advance date
              <Input className={field} type="date" value={date} min={month + "-01"} max={maxAdvanceDate} onChange={event => { setDate(event.target.value); setAdvanceId(""); }} required />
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
