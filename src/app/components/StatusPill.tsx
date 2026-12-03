import { sentenceCase } from "./ui/badge";

const statusTones: Record<string, string> = {
  "fully paid": "success", paid: "success", finished: "success", approved: "success",
  released: "success", "taken / released": "success", "converted to job": "success",
  unpaid: "outstanding", "partially paid": "outstanding", partial: "outstanding",
  pending: "warning", "cash advance": "warning", "in progress": "warning", ongoing: "warning", "ready for pickup": "warning",
};

const ledgerTones: Record<string, string> = {
  approved: "warning", completed: "success", canceled: "danger", cancelled: "danger", overdue: "danger",
};

export function StatusPill({ status, ledger = false }: { status: string; ledger?: boolean }) {
  const label = sentenceCase(status === "Released" ? "Taken / Released" : status);
  return <span className={ledger ? "status-pill record-status" : "status-pill"} data-tone={(ledger ? ledgerTones[label.toLowerCase()] : undefined) ?? statusTones[label.toLowerCase()] ?? "neutral"}>{label}</span>;
}
