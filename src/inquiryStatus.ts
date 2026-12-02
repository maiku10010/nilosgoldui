export type InquiryBucket = "Pending" | "Quoted" | "Converted to job" | "Closed";

export function inquiryBucket(status: string, quotedPrice: number): InquiryBucket | string {
  if (status === "Pending") return quotedPrice > 0 ? "Quoted" : "Pending";
  if (status === "Approved" || status === "Finished") return "Converted to job";
  if (status === "Rejected" || status === "Cancelled") return "Closed";
  return status;
}

export function inquiryMatchesTab(status: string, quotedPrice: number, tab: string) {
  return tab === "All" || inquiryBucket(status, quotedPrice) === tab;
}

/** Compare calendar dates so daylight-saving changes do not affect a quote's age. */
export function inquiryAgeDays(day: string, today: string): number | null {
  const elapsed = Date.parse(today) - Date.parse(day);
  return Number.isFinite(elapsed) ? Math.max(0, Math.floor(elapsed / 86_400_000)) : null;
}
