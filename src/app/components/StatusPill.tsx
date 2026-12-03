import { sentenceCase } from "./ui/badge";

const statusTones: Record<string, string> = {
  "fully paid": "success", paid: "success", finished: "success", approved: "success",
  released: "success", "taken / released": "success", "converted to job": "success",
  unpaid: "outstanding", "partially paid": "outstanding", partial: "outstanding",
  pending: "warning", "cash advance": "warning", "in progress": "warning", ongoing: "warning", "ready for pickup": "warning",
};

export function StatusPill({ status, tone }: { status: string; tone?: "neutral" | "warning" | "danger" | "info" }) {
  const label = sentenceCase(status === "Released" ? "Taken / Released" : status);
  return <span className="status-pill" data-tone={tone ?? statusTones[label.toLowerCase()] ?? "neutral"}>{label}</span>;
}
