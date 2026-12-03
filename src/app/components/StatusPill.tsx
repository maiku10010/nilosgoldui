import { CircleCheck, CircleHelp, CircleX, Clock } from "lucide-react";
import { sentenceCase } from "./ui/badge";

const statusTones: Record<string, string> = {
  "fully paid": "success", paid: "success", finished: "success", approved: "success",
  released: "success", "taken / released": "success", "converted to job": "success",
  unpaid: "outstanding", "partially paid": "outstanding", partial: "outstanding",
  pending: "warning", "cash advance": "warning", "in progress": "warning", ongoing: "warning", "ready for pickup": "warning",
};

const ledgerTones: Record<string, string> = {
  quoted: "warning", closed: "danger", approved: "warning", completed: "success", canceled: "danger", cancelled: "danger", overdue: "danger", rejected: "danger",
};

export function StatusPill({ status, ledger = false }: { status: string; ledger?: boolean }) {
  const label = sentenceCase(status === "Released" ? "Taken / Released" : status);
  const key = label.toLowerCase();
  if (!ledger) return <span className="status-pill" data-tone={statusTones[key] ?? "neutral"}>{label}</span>;

  const tone = ledgerTones[key] ?? statusTones[key];
  const Icon = tone === "success" ? CircleCheck : tone === "danger" ? CircleX : tone ? Clock : CircleHelp;
  return <span className="record-status" data-tone={tone}><Icon size={14} strokeWidth={1.75} aria-hidden="true" />{label}</span>;
}
