import { useEffect, useId, useState } from "react";
import { formatISO, isValid, parseISO } from "date-fns";
import { CalendarDays, ChevronDown } from "lucide-react";
import type { DayContentProps } from "react-day-picker";
import { Button } from "./ui/button";
import { Calendar } from "./ui/calendar";
import { Input } from "./ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

type Props = { startDate: string; endDate: string; onChange: (start: string, end: string) => void; label?: string };

function fromISO(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return undefined;
  const date = parseISO(value);
  return isValid(date) ? date : undefined;
}

const toISO = (date: Date) => formatISO(date, { representation: "date" });
const format = (value: string) => fromISO(value)?.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) ?? "";
const fullDate = new Intl.DateTimeFormat("en-PH", { dateStyle: "full" });

function RangeDay({ date }: DayContentProps) {
  return <><span aria-hidden="true">{date.getDate()}</span><span className="sr-only">{fullDate.format(date)}</span></>;
}

export function DateRangePicker({ startDate, endDate, onChange, label = "Date range" }: Props) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [month, setMonth] = useState(() => new Date());
  const id = useId();
  const from = fromISO(start);
  const to = fromISO(end);
  const reversed = !!from && !!to && start > end;
  const fromError = !from && (start || end) ? (start ? "Enter a valid date." : "Enter a start date.") : "";
  const toError = reversed ? "Use a date on or after From." :
    !to && (start || end) ? (end ? "Enter a valid date." : "Enter an end date.") : "";
  const display = !startDate && !endDate ? "All time" : `${startDate ? format(startDate) : "Beginning"} – ${endDate ? format(endDate) : "Present"}`;

  useEffect(() => {
    if (open && custom) document.getElementById(`${id}-from`)?.focus();
  }, [open, custom, id]);

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setCustom(false);
  };

  const apply = (start: string, end: string) => {
    onChange(start, end);
    changeOpen(false);
  };

  const preset = (name: string) => {
    const today = new Date();
    if (name === "All time") return apply("", "");
    if (name === "Custom") {
      if (custom) return;
      setStart(startDate);
      setEnd(endDate);
      setMonth(fromISO(startDate) ?? fromISO(endDate) ?? today);
      setCustom(true);
      return;
    }
    const first = new Date(today);
    if (name === "This month") first.setDate(1);
    if (name === "Last 30 days") first.setDate(first.getDate() - 29);
    if (name === "Year to date") first.setMonth(0, 1);
    apply(toISO(first), toISO(today));
  };

  return <Popover open={open} onOpenChange={changeOpen}>
    <PopoverTrigger asChild><Button variant="secondary" aria-label={`${label}: ${display}`} className="date-range-trigger"><CalendarDays size={16} /><span>{display}</span><ChevronDown size={14} /></Button></PopoverTrigger>
    <PopoverContent align="end" className="date-range-popover" aria-label={label}>
      <div className="date-range-presets" aria-label="Date range presets">{["This month", "Last 30 days", "Year to date", "All time", "Custom"].map(item => <Button key={item} variant={item === "Custom" && custom ? "primary" : "ghost"} size="sm" onClick={() => preset(item)}>{item}</Button>)}</div>
      {custom && <>
        <p id={`${id}-format`} className="mb-2 text-xs text-muted-foreground">Date format YYYY-MM-DD</p>
        <div className="date-range-fields">
          {[
            { key: "from", name: "From", value: start, error: fromError, setValue: setStart },
            { key: "to", name: "To", value: end, error: toError, setValue: setEnd },
          ].map(({ key, name, value, error, setValue }) => {
            const fieldId = `${id}-${key}`;
            return <div key={key}>
              <label htmlFor={fieldId} className="mb-1 block text-sm font-medium">{name}</label>
              <Input id={fieldId} value={value} placeholder="YYYY-MM-DD" aria-invalid={!!error}
                aria-describedby={`${id}-format${error ? ` ${fieldId}-error` : ""}`}
                onChange={event => {
                  const value = event.target.value;
                  setValue(value);
                  const date = fromISO(value);
                  if (date) setMonth(date);
                }} />
              {error && <p id={`${fieldId}-error`} className="mt-1 text-xs text-destructive">{error}</p>}
            </div>;
          })}
        </div>
        <Calendar mode="range" showOutsideDays={false} numberOfMonths={2} month={month} onMonthChange={setMonth}
          components={{ DayContent: RangeDay }}
          selected={from || to ? { from, to: reversed ? undefined : to } : undefined}
          onSelect={range => {
            setStart(range?.from ? toISO(range.from) : "");
            setEnd(range?.to ? toISO(range.to) : "");
          }} />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={() => { setStart(""); setEnd(""); }}>Clear</Button>
          <Button size="sm" disabled={!!fromError || !!toError} onClick={() => apply(start, end)}>Done</Button>
        </div>
      </>}
    </PopoverContent>
  </Popover>;
}
