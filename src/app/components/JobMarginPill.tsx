import { isLowMargin } from "../../jobsTable";
import { StatusPill } from "./StatusPill";

export function JobMarginPill({ margin }: { margin: number | null }) {
  if (margin === null) return <span className="text-muted-foreground">—</span>;
  return <span className="inline-flex flex-col items-end gap-1 align-middle">
    <StatusPill status={`${margin.toFixed(2)}%`} tone={margin < 0 ? "danger" : isLowMargin(margin) ? "warning" : "neutral"} />
    {margin < 0 && <StatusPill status="Selling below cost" tone="danger" />}
  </span>;
}
