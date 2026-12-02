import { useEffect, useState } from "react";
import { PageHeader } from "./PageHeader";
import { Button } from "./ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

type Receipt = {
  receipt_number: string;
  receipt_type: "SALE" | "REFUND";
  cancelled_at?: string | null;
  receipt_date: string;
  total_money: number;
  customer_id?: string | null;
  line_items: { id: string; item_name: string; line_modifiers?: { name: string; option: string }[] }[];
};

const currency = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const receiptDate = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila",
});

export function LoyverseReceipts({ baseUrl, apiFetch }: { baseUrl: string; apiFetch: typeof fetch }) {
  const [cursors, setCursors] = useState<string[]>([""]);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ receipts: Receipt[]; cursor?: string }>();
  const [customers, setCustomers] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [customerError, setCustomerError] = useState(false);
  const [loading, setLoading] = useState(true);
  const cursor = cursors[cursors.length - 1];

  useEffect(() => {
    const controller = new AbortController();
    const path = baseUrl + "/integrations/loyverse";
    const read = async (resource: string, query: URLSearchParams) => {
      const response = await apiFetch(path + "/" + resource + "?" + query, { signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Loyverse could not be reached.");
      return data;
    };
    const load = async () => {
      setLoading(true);
      setError("");
      setCustomerError(false);
      setResult(undefined);
      setCustomers({});
      try {
        const query = new URLSearchParams({ limit: "25" });
        if (cursor) query.set("cursor", cursor);
        const page: { receipts: Receipt[]; cursor?: string } = await read("receipts", query);
        const ids = [...new Set(page.receipts.flatMap(receipt => receipt.customer_id ? [receipt.customer_id] : []))];
        if (ids.length) {
          try {
            const data: { customers: { id: string; name: string }[] } = await read("customers", new URLSearchParams({ customer_ids: ids.join(",") }));
            if (!controller.signal.aborted) setCustomers(Object.fromEntries(data.customers.map(({ id, name }) => [id, name])));
          } catch {
            if (!controller.signal.aborted) setCustomerError(true);
          }
        }
        if (!controller.signal.aborted) setResult(page);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Receipts could not be loaded.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [apiFetch, baseUrl, cursor, revision]);

  return <section className="min-w-0 space-y-4">
    <PageHeader title="Loyverse receipts" description="View sales and refunds recorded at the POS." action={
      <Button variant="secondary" disabled={loading} onClick={() => {
        setCursors([""]);
        setRevision(value => value + 1);
      }}>Refresh</Button>
    } />
    {loading && <p role="status" className="text-sm text-muted-foreground">Loading receipts…</p>}
    {error && <p role="alert" className="text-sm">{error}</p>}
    {customerError && <p role="status" className="text-sm text-muted-foreground">Customer names could not be loaded. Refresh to try again.</p>}
    {result && (result.receipts.length ? <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
      <Table aria-label="Loyverse receipts">
        <TableHeader><TableRow>
          <TableHead scope="col">Receipt</TableHead><TableHead scope="col">Customer</TableHead>
          <TableHead scope="col">Service / item</TableHead><TableHead scope="col">Modifier</TableHead>
          <TableHead scope="col" className="text-right">Amount</TableHead>
        </TableRow></TableHeader>
        <TableBody>{result.receipts.map(receipt => <TableRow key={receipt.receipt_number}>
          <TableCell className="align-top">
            <div className="font-medium">{receipt.receipt_number}</div>
            <div className="text-xs text-muted-foreground">{receiptDate.format(new Date(receipt.receipt_date))}</div>
            {(receipt.cancelled_at || receipt.receipt_type === "REFUND") && <div className="text-xs">{receipt.cancelled_at ? "Cancelled" : "Refund"}</div>}
          </TableCell>
          <TableCell className="align-top">{receipt.customer_id ? customers[receipt.customer_id] || "Customer unavailable" : "Walk-in"}</TableCell>
          <TableCell colSpan={2} className="p-0 align-top">
            {receipt.line_items.map((line, index) => <div key={line.id ?? index} className="grid min-h-8 grid-cols-2 gap-2 px-2 py-1">
              <span>{line.item_name}</span>
              <span>{line.line_modifiers?.map(modifier => modifier.option).join(", ") || "—"}</span>
            </div>)}
          </TableCell>
          <TableCell className="text-right align-top tabular-nums">{currency.format(receipt.total_money)}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </div> : <p className="text-sm text-muted-foreground">No Loyverse receipts found.</p>)}
    {(cursors.length > 1 || result?.cursor) && <div className="flex flex-wrap gap-2">
      <Button variant="secondary" disabled={loading || cursors.length === 1} onClick={() => setCursors(items => items.slice(0, -1))}>Newer</Button>
      <Button variant="secondary" disabled={loading || !result?.cursor} onClick={() => {
        if (result?.cursor) setCursors(items => [...items, result.cursor!]);
      }}>Older</Button>
    </div>}
  </section>;
}
