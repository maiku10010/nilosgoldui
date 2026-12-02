/** Date-only records keep their date; timestamps use the workshop's Manila time. */
export function recordDay(value?: string): string {
  if (!value) return '';
  const dateOnly = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  if (dateOnly) return [dateOnly[1], dateOnly[2].padStart(2, "0"), dateOnly[3].padStart(2, "0")].join("-");
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const part = (type: string) => parts.find(p => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function recordDayLabel(day: string, includeYear = true): string {
  return day ? new Date(`${day}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: includeYear ? 'numeric' : undefined }) : 'Date unavailable';
}
