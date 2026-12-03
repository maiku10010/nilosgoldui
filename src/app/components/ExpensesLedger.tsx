import { recordDayLabel } from "../../recordDay";
import { SelectField, SelectOption } from "./ui/select";
import { useSearchText, useViewParam } from "../viewState";
import { useMemo, useState } from 'react';
import { ChevronDown, Download, PenSquare, Plus, Search, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { expenseCategories, expenseCategory, expenseTotals, expensesCsv, selectExpenses, type ExpenseRecord } from '../../expensesView';
import { Button } from './ui/button';
import { PageHeader } from './PageHeader';
import { DropdownMenuCheckboxItem, DropdownMenuItem, DropdownMenuLabel } from './ui/dropdown-menu';
import { RecordMenu, RecordOptions } from './RecordMenu';
import { DateRangePicker } from './DateRangePicker';

const money = (n: number, decimals = 2) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
const compactMoney = (n: number) => '₱' + new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 0 }).format(n);
const displayDate = (date: string, month = false) => month
  ? new Date(date + "-01T00:00:00").toLocaleDateString("en-PH", { month: "short", year: "numeric" })
  : recordDayLabel(date);
export function ExpensesLedger({ expenses, onAdd, onEdit, onDelete, payroll = false }: { payroll?: boolean; expenses: ExpenseRecord[]; onAdd: () => void; onEdit: (row: ExpenseRecord) => void; onDelete: (id: string) => void }) {
  const title = payroll ? "Payroll" : "Expenses";
  const entryName = payroll ? "payment" : "expense";
  const prefix = payroll ? "payment" : "expense";
  const [query, setQuery] = useSearchText(prefix + "Search");
  const [categories, setCategories] = useViewParam<string[]>(prefix + "Categories", []);
  const validDate = (value: string) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
  const [start, setStart] = useViewParam<string>(prefix + "From", '', validDate);
  const [end, setEnd] = useViewParam<string>(prefix + "To", '', validDate);
  const [page, setPage] = useViewParam<number>(prefix + "Page", 1);
  const [oldestFirst, setOldestFirst] = useViewParam<boolean>(prefix + "OldestFirst", false);
  const [size, setSize] = useViewParam<number>(prefix + "Size", 25, value => [10, 25, 50, 100].includes(value));
  const [showAllMonths, setShowAllMonths] = useViewParam<boolean>(prefix + "ShowAllMonths", false);
  const [collapsedDates, setCollapsedDates] = useState<Set<string>>(() => new Set());
  const invalidRange = !!start && !!end && start > end;
  const filtered = useMemo(() => selectExpenses(expenses, { query, categories, start, end }), [expenses, query, categories, start, end]);
  const daily = useMemo(() => expenseTotals(filtered, 10), [filtered]);
  const chartExpenses = useMemo(() => selectExpenses(expenses, { query, categories, start: '', end: '' }), [expenses, query, categories]);
  const monthly = useMemo(() => expenseTotals(chartExpenses), [chartExpenses]);
  const monthKeys = useMemo(() => Array.from({ length: 12 }, (_, index) => {
    const date = new Date(new Date().getFullYear(), new Date().getMonth() - 11 + index, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }), []);
  const monthlyChart = monthKeys.map(key => ({ key, month: new Date(`${key}-01T00:00:00`).toLocaleDateString('en-PH', { month: 'short' }), amount: monthly.get(key) ?? 0 }));
  const visibleMonths = showAllMonths ? monthlyChart : monthlyChart.filter(month => month.amount !== 0);
  const hasMonthlyChartData = monthlyChart.some(month => month.amount > 0);
  const total = filtered.reduce((sum, row) => sum + row.amount, 0);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const pageStart = (current - 1) * size;
  const ordered = oldestFirst ? [...filtered].sort((a, b) => a.expDate.localeCompare(b.expDate)) : filtered;
  const dateGroups = new Map<string, ExpenseRecord[]>();
  for (const row of ordered.slice(pageStart, pageStart + size)) {
    const group = dateGroups.get(row.expDate);
    if (group) group.push(row);
    else dateGroups.set(row.expDate, [row]);
  }
  const toggleDate = (date: string) => {
    setCollapsedDates(previous => {
      const next = new Set(previous);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  };
  const options = [...new Set([...expenseCategories, ...expenses.map(row => expenseCategory(row.category))])];
  const monthEnd = (key: string) => {
    const [year, month] = key.split('-').map(Number);
    return `${key}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
  };
  const selectedMonth = visibleMonths.find(({ key }) => start === key + '-01' && end === monthEnd(key))?.key ?? '';
  const selectMonth = (key: string) => {
    setStart(`${key}-01`); setEnd(monthEnd(key)); setPage(1);
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([expensesCsv(ordered)], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a'); link.href = url; link.download = `${title.toLowerCase()}-${start || 'all'}-${end || 'dates'}.csv`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <div className="space-y-4">
    <PageHeader title={title} description={payroll ? "Record payroll payments and review payment history. Payments also appear in Expenses." : "Track operating costs and workshop spending."} action={<div className="flex flex-wrap items-center gap-3">
      <Button variant="secondary" onClick={download} disabled={!filtered.length || invalidRange}><Download size={16} />Export CSV</Button>
      <Button onClick={onAdd}><Plus size={16} />{payroll ? "Record payment" : "Add expense"}</Button>
    </div>} />
    <section className="rounded-xl border border-border bg-card p-4" aria-label="Filtered total">
      <div className="text-xs text-muted-foreground">Total {payroll ? "payments" : "expenses"}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{money(total)}</div>
    </section>
    <section className="expense-month-chart" aria-label={`Monthly ${title.toLowerCase()} totals for the last 12 months`}>
      <div className="expense-month-chart-heading">
        <div><span className="text-sm font-semibold">Monthly totals</span><p className="mt-1 text-xs text-muted-foreground">Last 12 months · Select a month to filter entries{selectedMonth ? ` · Selected: ${displayDate(selectedMonth, true)}` : ''}</p></div>
        {hasMonthlyChartData && <label className="expense-month-toggle">Month
          <SelectField aria-label="Month" value={selectedMonth} onValueChange={value => { if (value) selectMonth(value); else { setStart(''); setEnd(''); setPage(1); } }}>
            <SelectOption value="">No month selected</SelectOption>
            {visibleMonths.map(month => <SelectOption key={month.key} value={month.key}>{displayDate(month.key, true)} ({money(month.amount)})</SelectOption>)}
          </SelectField>
        </label>}
        <label className="expense-month-toggle"><input type="checkbox" checked={showAllMonths} onChange={event => setShowAllMonths(event.target.checked)} />Show all 12 months</label>
      </div>
      {!hasMonthlyChartData ? <p className="mt-3 text-sm text-muted-foreground">No {entryName}s in the last 12 months for the current filters.</p> :
        <div className="expense-month-chart-plot"><ResponsiveContainer width="100%" height="100%">
          <BarChart data={visibleMonths} margin={{ top: 26, right: 16, left: 16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="month" interval={0} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
            <YAxis hide />
            <Tooltip cursor={{ fill: 'var(--muted)', opacity: .6 }} formatter={(value: number) => money(value)} labelFormatter={(_, payload) => payload?.[0]?.payload?.key ? displayDate(payload[0].payload.key, true) : ''} contentStyle={{ background: 'var(--card)', borderColor: 'var(--border)', color: 'var(--foreground)', borderRadius: 8, fontSize: 12 }} labelStyle={{ color: 'var(--foreground)' }} itemStyle={{ color: 'var(--foreground)' }} />
            <Bar isAnimationActive={false} dataKey="amount" name={title} fill="var(--navy)" radius={[4, 4, 0, 0]} maxBarSize={40} cursor="pointer" onClick={(entry: any) => { const key = entry?.payload?.key ?? entry?.key; if (key) selectMonth(key); }}>
              {visibleMonths.map(month => <Cell key={month.key} fill={month.key === selectedMonth ? 'var(--gold)' : 'var(--navy)'} />)}
              <LabelList dataKey="amount" position="top" offset={8} formatter={(value: number) => value ? compactMoney(value) : ''} fill="var(--foreground)" fontSize={12} fontWeight={500} />
            </Bar>
          </BarChart>
        </ResponsiveContainer></div>}
    </section>
    <div className="record-panel">
      <div className="record-toolbar">
        <DateRangePicker startDate={start} endDate={end} onChange={(from, to) => { setStart(from); setEnd(to); setPage(1); }} label={payroll ? "Payment date range" : "Expense date range"} />
        <div className="record-search relative">
          <Search size={15} strokeWidth={1.5} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input type="search" aria-label={`Search ${entryName}s`} placeholder="Search..." value={query}
            onChange={event => { setQuery(event.target.value); setPage(1); }}
            className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        </div>
        <div className="record-controls">
          {!payroll && <RecordMenu label={categories.length ? `Filter (${categories.length})` : "Filter"} kind="filter">
            <DropdownMenuLabel className="record-menu-label">Category</DropdownMenuLabel>
            {options.map(category => <DropdownMenuCheckboxItem key={category} checked={categories.includes(category)}
              onSelect={event => event.preventDefault()} onCheckedChange={checked => {
                setCategories(previous => checked ? [...previous, category] : previous.filter(value => value !== category));
                setPage(1);
              }}>{category}</DropdownMenuCheckboxItem>)}
          </RecordMenu>}
          <RecordMenu label="Sort" kind="sort">
            <RecordOptions label="By date" value={String(oldestFirst)} options={[["false", "Newest to oldest"], ["true", "Oldest to newest"]]}
              onChange={value => { setOldestFirst(value === "true"); setPage(1); }} />
          </RecordMenu>
        </div>
        {(query || categories.length > 0 || start || end) && <Button variant="ghost" className="record-action"
          onClick={() => { setQuery(''); setCategories([]); setStart(''); setEnd(''); setPage(1); }}>Clear filters</Button>}
      </div>
      {invalidRange && <p role="alert" className="mb-3 text-sm text-danger">The end date must be on or after the start date.</p>}
      <div className="expense-table-container record-table" tabIndex={0} role="region" aria-label={`${title} entries grouped by date`}>
        <table className="expense-table">
          <colgroup><col /><col style={{ width: '24%' }} /><col style={{ width: '20%' }} /><col style={{ width: 112 }} /></colgroup>
          <thead><tr><th scope="col">Description</th><th scope="col">Category</th><th scope="col" className="expense-number">Amount</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          {[...dateGroups].map(([date, rows]) => {
            const expanded = !collapsedDates.has(date);
            return <tbody key={date}>
              <tr className="expense-day">
                <th colSpan={2} scope="rowgroup">
                  <button type="button" className="expense-day-toggle" aria-expanded={expanded} onClick={() => toggleDate(date)}>
                    <ChevronDown size={16} aria-hidden="true" />
                    <span>{displayDate(date)}{ordered[pageStart - 1]?.expDate === date && <small> · continued</small>}</span>
                  </button>
                </th>
                <td className="expense-number"><span>Daily subtotal</span><strong>{money(daily.get(date) ?? 0)}</strong></td>
                <td />
              </tr>
              {expanded && rows.map(row => {
                const category = expenseCategory(row.category);
                return <tr key={row.expenseId} className="expense-row">
                  <td className="expense-description"><span className="record-title">{row.description || '—'}</span><span className="record-meta">{row.expenseId}</span></td>
                  <td className="expense-category-label">{category}</td>
                  <td className="expense-number font-medium">{money(row.amount)}</td>
                  <td><div className="record-actions">
                    {row.expenseId.startsWith('payroll-') ? <span className="text-xs text-muted-foreground">From payroll</span> :
                      <RecordMenu kind="actions" label={`Actions for ${entryName} ${row.expenseId}`}>
                        <DropdownMenuItem onSelect={() => onEdit(row)}><PenSquare />Edit {entryName}</DropdownMenuItem>
                        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(row.expenseId)}><Trash2 />Delete {entryName}</DropdownMenuItem>
                      </RecordMenu>}
                  </div></td>
                </tr>;
              })}
            </tbody>;
          })}
          {!dateGroups.size && <tbody><tr><td colSpan={4} className="expense-empty">{expenses.length ? `No ${entryName}s match your filters.` : `No ${entryName}s recorded yet.`}</td></tr></tbody>}
        </table>
      </div>
    </div>
    <div className="expense-pagination"><p>{filtered.length ? `${(current - 1) * size + 1}–${Math.min(current * size, filtered.length)} of ${filtered.length} ${entryName}s` : `0 ${entryName}s`}</p><span className="text-xs text-muted-foreground">Daily subtotals include all matching {entryName}s for that date.</span><div className="pagination-size">Rows per page <SelectField aria-label="Rows per page" value={size} onValueChange={value => { setSize(Number(value)); setPage(1); }}>{[10, 25, 50, 100].map(n => <SelectOption key={n} value={n}>{n}</SelectOption>)}</SelectField></div><Button variant="secondary" disabled={current <= 1} onClick={() => setPage(current - 1)}>Previous</Button><span>Page {current} of {pages}</span><Button variant="secondary" disabled={current >= pages} onClick={() => setPage(current + 1)}>Next</Button></div>
  </div>;
}
