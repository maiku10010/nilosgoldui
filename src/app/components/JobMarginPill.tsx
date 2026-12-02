import { isLowMargin } from "../../jobsTable";
import { StatusPill } from "./StatusPill";

export function JobMarginPill({ margin }: { margin: number | null }) {
  if (margin === null) return <span className="text-muted-foreground">—</span>;
  return <StatusPill status={`${margin.toFixed(2)}%`} tone={margin < 0 ? "danger" : isLowMargin(margin) ? "warning" : "neutral"} />;
}
