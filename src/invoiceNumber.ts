export function formatInvoiceNumber(invoiceId: string): string {
  return invoiceId.replace(/^(\d{4})-(\d{1,2})-(\d{1,2})(?=$|-T\d+$)/, (_, year, month, day) =>
    [year, month.padStart(2, "0"), day.padStart(2, "0")].join("-"));
}
