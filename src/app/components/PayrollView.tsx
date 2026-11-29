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
  gross: string; deduction: string; net: string;
  jobs: { invoiceId: string; jobCostId?: string; date: string; itemName: string; laborCost: string }[];
  advances: Advance[]; deductions: Advance[];
};

const money = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const manilaToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Manila", dateStyle: "short" }).format(new Date());
const field = "h-9 rounded-md border border-input bg-background px-3 text-sm";

export function PayrollView({ baseUrl, apiFetch, legacy }: {
  baseUrl: string; apiFetch: typeof fetch; legacy: ReactNode;
}) {
  const [month, setMonth] = useState(() => manilaToday().slice(0, 7));
  const [showLegacy, setShowLegacy] = useState(false);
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
  const currentYear = Number(manilaToday().slice(0, 4));
  return <div className="space-y-4">
    {showLegacy ? <Button variant="secondary" onClick={() => setShowLegacy(false)}>Back to monthly payroll</Button> : <PageHeader title="Payroll" description="Review labor earnings by sale and record monthly payroll." action={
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
        : records.length ? records.map(record => <PayrollEmployee key={`${month}:${record.empId}`} record={record} month={month} save={async payload => {
          const response = await apiFetch(`${baseUrl}/payroll/${encodeURIComponent(record.empId)}/${month}`, {
            method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
          });
          if (!response.ok) throw new Error((await response.json()).error ?? "Payroll could not be saved.");
          refresh();
        }} />) : <p className="text-sm text-muted-foreground">No active employees.</p>}
    </>}
  </div>;
}

function PayrollEmployee({ record, month, save }: {
  record: EmployeePayroll; month: string;
  save: (payload: { status: Status; advance?: Advance }) => Promise<void>;
}) {
  const [status, setStatus] = useState<Status>(record.status);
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
      await save({ status, ...(advanceSelected ? { advance: { id, date, amount: Number(amount).toFixed(2) } } : {}) });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Payroll could not be saved.");
    } finally {
      setPending(false);
    }
  };

  const totalLines = [["Gross labor total", record.gross], ["Previous Month Cash Advance Deduction", record.deduction], ["Net payable", record.net]];
  return <section className="space-y-4 rounded-xl border border-border bg-card p-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h2 className="font-semibold">{record.empName}</h2><p className="text-xs text-muted-foreground">{record.empId}</p></div>
      <span className="rounded-md bg-muted px-2 py-1 text-xs">{record.status}</span>
    </div>
    {record.jobs.length ? <ul className="divide-y divide-border border-y border-border text-sm" aria-label="Assigned sales">
      {record.jobs.map(job => <li key={job.invoiceId} className="flex justify-between gap-3 py-2">
        <div><div>{job.itemName}</div><div className="text-xs text-muted-foreground">{job.invoiceId} · {job.date}</div></div>
        <span className="shrink-0 tabular-nums">{money.format(Number(job.laborCost))}</span>
      </li>)}
    </ul> : <p className="text-sm text-muted-foreground">No assigned sales this month.</p>}
    <dl className="space-y-2 text-sm">
      {totalLines.map(([label, value], index) => <div key={label} className={`flex justify-between gap-3 ${index === 2 ? "border-t border-border pt-2 font-semibold" : ""}`}>
        <dt>{label}</dt><dd className="shrink-0 tabular-nums">{money.format(index === 1 && Number(value) ? -Number(value) : Number(value))}</dd>
      </div>)}
    </dl>
    {record.advances.length > 0 && <div className="text-sm">
      <h3 className="font-medium">Cash advances recorded this month</h3>
      <ul className="mt-1 space-y-1 text-muted-foreground">{record.advances.map(advance => <li key={advance.id} className="flex justify-between gap-3"><span>{advance.date.slice(0, 10)}</span><span>{money.format(Number(advance.amount))}</span></li>)}</ul>
    </div>}
    <form onSubmit={submit} className="space-y-2 border-t border-border pt-3">
      <fieldset disabled={pending} className="flex flex-wrap items-end gap-3">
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
            <Input type="date" value={date} min={month + "-01"} onChange={event => { setDate(event.target.value); setAdvanceId(""); }} required />
          </label>
        </>}
        <Button type="submit" disabled={pending || (advanceSelected ? Number(amount) <= 0 : status === record.status)}>
          {pending ? "Saving…" : advanceSelected ? "Record cash advance" : "Save status"}
        </Button>
      </fieldset>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </form>
  </section>;
}
