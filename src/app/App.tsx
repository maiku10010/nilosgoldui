import { RecordMenu, RecordOptions } from "./components/RecordMenu";
import { StatusPill } from "./components/StatusPill";
import { formatInvoiceNumber } from "../invoiceNumber";
import { readableError } from "../lib/readableError";
import { titleCase } from "../lib/titleCase";
import { recordDay, recordDayLabel } from "../recordDay";
import { UsersPage, PasswordPage } from "./components/UserManagement";
import { PayrollView } from "./components/PayrollView";
import { quotedLaborCost, changeCostingService, optionalCostValue, applyInquiryToCosting } from "../costingForm";
import { SERVICE_RULES, stripDisallowedFields, getInquiryServiceType, type ServiceType } from "../lib/serviceRules";
import { JobsTable } from "./components/JobsTable";
import { FinishSaleModal } from "./components/FinishSaleModal";
import { ExpensesLedger } from "./components/ExpensesLedger";
import { expenseCategories, expenseCategory, expenseCategoryColor } from "../expensesView";
import { Dashboard } from "./components/Dashboard";
import * as ReorderSlider from "@radix-ui/react-slider";
import { Button } from "./components/ui/button";
import { Badge, sentenceCase } from "./components/ui/badge";
import { SelectField, SelectOption } from "./components/ui/select";
import { PageHeader } from "./components/PageHeader";
import { DateRangePicker } from "./components/DateRangePicker";
import { DatePicker } from "./components/DatePicker";
import { CurrencyInput } from "./components/CurrencyInput";
import { salePaymentSummary } from "../moneyInput";
import { paymentStatus, isSalesRecord, pickupLabel } from "../saleStatus";
import { costingSummary, goldStockError, goldStockSources, jobMaterialSource, gramsToMilligrams, milligramsToGrams, materialStockWarning } from "../goldStock";
import { roundTwo } from "../rounding";
import { BrowserRouter, Link, useLocation, useNavigate } from "react-router";
import * as Tabs from "@radix-ui/react-tabs";
import { useViewParam } from "./viewState";
import { Children, cloneElement, useId, Fragment, isValidElement, useState, useEffect, useMemo, useRef, createContext, useContext } from "react";
import goldsmithLogo from "../assets/nilosgold_logo.jpg";
import {
  Search, Plus, X, Crown, TrendingDown, Download, Info,
  Package, BarChart3, DollarSign, Gem, Sun, Moon, PenSquare, Trash2,
  ArrowUpDown, ChevronUp, ChevronDown, LayoutDashboard, BriefcaseBusiness,
  Receipt, ShieldCheck, ScrollText, PanelLeftClose, PanelLeftOpen, UserRound, LogOut, MessageSquare, Phone, Wallet,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from "recharts";
import { isValidEmail, isValidPHContact, normalizeContactInput } from "../validation";
import { ContactInput } from "./components/ContactInput";
import { inventoryStockKey, summarizeInventory, groupInventory, sortInventoryStock, sumGemstonePieces, estimateGoldValue } from "../inventorySummary";
import { inquiryAgeDays, inquiryBucket, inquiryMatchesTab } from "../inquiryStatus";
import { relativeTime } from "../relativeTime";
import { approvalChanges, approvalContext, approvalFieldLabel, approvalValue } from "../approvalDiff";
import { Sheet, SheetTrigger, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetDescription } from "./components/ui/sheet";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuItem } from "./components/ui/dropdown-menu";

// ── config ─────────────────────────────────────────────────────────────────
// Keep deployed sessions first-party so Safari can retain the HttpOnly cookie.
const BASE_URL = (import.meta.env.PROD ? "/api" : (import.meta.env.VITE_API_BASE_URL ?? "/api")).replace(/\/$/, "");
const apiFetch = (input: RequestInfo | URL, init: RequestInit = {}) => fetch(input, { ...init, credentials: "include" });
type ToastMessage = { message: string; actionLabel?: string; onAction?: () => void };
const notify = (message: string | ToastMessage) => window.dispatchEvent(new CustomEvent("nilosgold:toast", { detail: typeof message === "string" ? { message } : message }));
// Keep existing call sites on the in-app toast surface instead of native dialogs.
const alert = (message: string) => notify(readableError(message));

function ToastHost() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  useEffect(() => {
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      setToast(typeof detail === "string" ? { message: detail } : detail);
      window.setTimeout(() => setToast(null), 5000);
    };
    window.addEventListener("nilosgold:toast", onToast);
    return () => window.removeEventListener("nilosgold:toast", onToast);
  }, []);
  if (!toast) return null;
  return <div className="fixed bottom-5 right-5 z-[100] flex max-w-sm items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm text-card-foreground shadow-2xl" role="status" aria-live="polite"><span>{toast.message}</span>{toast.onAction && <Button variant="ghost" className="shrink-0" onClick={() => { toast.onAction?.(); setToast(null); }}>{toast.actionLabel ?? "Undo"}</Button>}</div>;
}

type ConfirmationRequest = { title: string; message: string; confirmLabel?: string; onConfirm: () => void | Promise<void> };
const ConfirmationContext = createContext<(request: ConfirmationRequest) => void>(() => undefined);
const useConfirmation = () => useContext(ConfirmationContext);

function ConfirmationDialog({ request, onClose }: { request: ConfirmationRequest; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const confirm = async () => { setBusy(true); try { await request.onConfirm(); onClose(); } finally { setBusy(false); } };
  return <div className="fixed inset-0 z-[60] flex items-center justify-center bg-overlay backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="confirmation-title">
    <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl mx-4">
      <h2 id="confirmation-title" className="text-base font-semibold">{request.title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{request.message}</p>
      <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" type="button" disabled={busy} onClick={onClose} className="text-sm">Cancel</Button><Button variant="primary" type="button" disabled={busy} onClick={confirm} className="text-sm">{busy ? "Working…" : (request.confirmLabel ?? "Confirm")}</Button></div>
    </div>
  </div>;
}

// ── formatters ─────────────────────────────────────────────────────────────
const marginVariant = (margin: number) => margin >= 50 ? "success" : margin >= 25 ? "warning" : "danger";

const php = (n: number) =>
  "₱" + n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n: number) => n.toFixed(2) + "%";
const fmtDate = (day: string) => recordDayLabel(recordDay(day));
const todayISO = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
};

const formatContact = (value: string) => { const digits = value.replace(/\D/g, ""); return digits.length === 11 && digits.startsWith("09") ? `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}` : value || "—"; };
const numeric = (value: unknown) => Number(value ?? 0);
const apiDate = (value: unknown) => value ? String(value).slice(0, 10) : new Date().toISOString().slice(0, 10);
const statusLabel = (value: unknown): string => {
  const labels: Record<string, string> = {
    PENDING: "Pending", APPROVED: "Approved", REJECTED: "Rejected", FINISHED: "Finished",
    IN_PROGRESS: "In Progress", READY_FOR_PICKUP: "Ready for Pickup", CANCELLED: "Cancelled", PARTIAL: "Partial", PAID: "Paid", RELEASED: "Released",
  };
  const status = String(value ?? "Pending");
  return labels[status] ?? status;
};
const isCompletedSale = (sale: Sale) => ["Finished", "Paid", "Released"].includes(sale.status);
const normalizeSale = (row: any): Sale => ({
  id: row.invoiceId,
  invoiceId: row.invoiceId,
  jobCostId: row.jobCostId ?? row.job?.jobCostId,
  loyverseModifier: String(row.invoiceId).startsWith("LV-") ? row.description ?? undefined : undefined,
  jobStatus: row.job?.status ? statusLabel(row.job.status) : undefined,
  date: recordDay(row.salesDate ?? row.date) || apiDate(null),
  empId: row.empId ?? row.job?.empId ?? undefined,
  clientId: row.clientId ?? row.client?.clientId,
  clientName: row.clientName ?? row.client?.clientName ?? "",
  contactNum: normalizeContactInput(row.contactNum ?? row.client?.contactNum ?? ""),
  email: row.email ?? row.client?.email ?? "",
  serviceType: row.serviceType ?? "Custom",
  price: numeric(row.price),
  payment: numeric(row.payment),
  payments: Array.isArray(row.payments) ? row.payments.map((p: any) => ({ amount: numeric(p.amount), paidAt: p.paidAt ? String(p.paidAt).slice(0, 10) : null })) : undefined,
  balance: numeric(row.balance ?? (numeric(row.price) - numeric(row.payment))),
  receiptSentAt: row.receiptSentAt ? String(row.receiptSentAt) : null,
  status: statusLabel(row.status) as SaleStatus,
});
function InquiryPaymentPill({ paid }: { paid: boolean }) {
  return <StatusPill status={paid ? "Fully paid" : "Unpaid"} ledger />;
}

const normalizeJobCost = (row: any): JobCost => {
  const sellingPrice = roundTwo(row.sellingPrice ?? row.sales?.price ?? row.sale?.price);
  const sale = row.sales ?? row.sale;
  const storedType = row.serviceType ?? sale?.serviceType;
  const serviceType = Object.hasOwn(SERVICE_RULES, storedType) ? storedType as ServiceType : "Custom";
  const rules = SERVICE_RULES[serviceType as ServiceType] ?? SERVICE_RULES.Custom;
  const goldCostPerG = rules.gold ? roundTwo(numeric(row.goldCostPerG)) : 0;
  const summary = costingSummary(String(row.goldUsed ?? 0), String(row.goldScrap ?? 0), String(goldCostPerG), String(row.stoneCost ?? 0), String(row.laborCost ?? 0), String(sellingPrice), serviceType);
  const goldCost = summary.goldCost;
  const totalCost = roundTwo(summary.total + numeric(row.otherCost));
  return { hasInquiryQuote: row.inquiry?.quotedPrice != null, quotedPrice: row.inquiry?.quotedPrice != null ? numeric(row.inquiry.quotedPrice) : numeric(sale?.price ?? sellingPrice), serviceType, jobDate: row.jobDate ? String(row.jobDate) : undefined, jobCostId: String(row.jobCostId ?? ""), invoiceId: String(row.invoiceId ?? sale?.invoiceId ?? ""), clientName: String(row.clientName ?? sale?.client?.clientName ?? row.inquiry?.customerName ?? ""), itemName: row.itemName ?? "", deadline: row.deadline || row.deliveryDate ? String(row.deadline ?? row.deliveryDate).slice(0, 10) : "", empId: row.empId, staffName: row.employee?.empName, inquiryId: row.inquiryId ?? row.inquiry?.inquiryId, status: statusLabel(row.status), sale: sale ? normalizeSale(sale) : undefined, goldUsed: rules.gold ? numeric(row.goldUsed) : 0, goldScrap: rules.scrap ? numeric(row.goldScrap) : 0, customerGold: row.customerGold === true, goldKarat: row.goldKarat == null ? null : numeric(row.goldKarat), goldCostPerG, commissionGoldRate: row.commissionGoldRate == null ? null : numeric(row.commissionGoldRate), goldCost, stoneCost: rules.stone && row.stoneCost != null ? roundTwo(numeric(row.stoneCost)) : null, laborCost: roundTwo(numeric(row.laborCost)), totalCost, sellingPrice, profit: roundTwo(sellingPrice - totalCost), marginPct: roundTwo(sellingPrice ? ((sellingPrice - totalCost) / sellingPrice) * 100 : 0) };
};
const isJobInventoryMovement = (entry: InvEntry) => Boolean(entry.jobCostId && ["GOLD", "SILVER", "SCRAP"].includes(entry.category));
const normalizeInventory = (row: any): InvEntry => ({ id: row.referenceId, jobCostId: row.jobCostId ?? null, date: apiDate(row.updatedAt ?? row.date), referenceId: row.referenceId, itemName: row.itemName ?? row.referenceId, category: row.category ?? "GOLD", goldKarat: (row.sourceKarat ?? row.goldKarat) == null ? null : numeric(row.sourceKarat ?? row.goldKarat), quantityIn: numeric(row.quantityIn ?? row.goldIn), quantityOut: numeric(row.quantityOut ?? row.goldOut), quantityLoss: numeric(row.quantityLoss ?? row.scraps ?? row.scrap), balance: numeric(row.balance ?? row.totalGold), unit: row.unit ?? "grams", unitPrice: row.unitPrice == null ? null : numeric(row.unitPrice) });
const normalizeInquiry = (row: any): Inquiry => ({ serviceType: getInquiryServiceType(row), inquiryId: String(row.inquiryId ?? ""), date: recordDay(row.inqDate ?? row.date), customerName: String(row.customerName ?? ""), contactInfo: normalizeContactInput(String(row.contactInfo ?? "")), email: String(row.email ?? ""), details: String(row.details ?? ""), category: String(row.category ?? ""), quotedPrice: numeric(row.quotedPrice), isFullyPaid: Boolean(row.isFullyPaid), status: statusLabel(row.status) as InqStatus });
const normalizeExpense = (row: any): Expense => ({ expenseId: String(row.expenseId ?? ""), expDate: apiDate(row.expDate ?? row.date), category: String(row.category ?? ""), description: String(row.description ?? ""), amount: numeric(row.amount) });
const asRows = (value: unknown): any[] => Array.isArray(value) ? value : [];
const loadDashboardApprovals = async () => {
  const response = await apiFetch(BASE_URL + "/approvals");
  if (!response.ok) throw new Error("Approvals could not be loaded.");
  return asRows(await response.json());
};

// ── types ──────────────────────────────────────────────────────────────────
type SaleStatus = "Ongoing" | "Paid" | "Released" | "Pending" | "Finished" | "Partial" | "Cancelled";
type InqStatus = "Yes" | "No" | "Pending" | "Approved" | "Rejected" | "Finished";

interface Sale {
  loyverseModifier?: string;
  empId?: string;
  payments?: { amount: number; paidAt: string | null }[];
  id: string; invoiceId: string; date: string; clientId?: string; jobCostId?: string;
  clientName: string; contactNum: string; email?: string; serviceType: ServiceType;
  price: number; payment: number; balance: number; status: SaleStatus; jobStatus?: string; receiptSentAt?: string | null;
}
interface JobCost {
  serviceType: ServiceType;
  jobDate?: string;
  jobCostId: string; invoiceId: string; clientName: string; itemName: string; deadline: string; empId?: string; staffName?: string; hasInquiryQuote?: boolean;
  quotedPrice?: number; inquiryId?: string; status: string; sale?: Sale; goldKarat?: number | null; customerGold?: boolean;
  goldUsed: number; goldScrap: number; goldCostPerG: number; commissionGoldRate?: number | null; goldCost: number;
  stoneCost: number | null; laborCost: number; totalCost: number;
  sellingPrice: number; profit: number; marginPct: number;
}
interface InvEntry {
  id: string; date: string; referenceId: string; itemName: string;
  category: string; goldKarat?: number | null; jobCostId?: string | null; quantityIn: number; quantityOut: number; quantityLoss: number; balance: number; unit: string; unitPrice: number | null;
}
interface Inquiry {
  serviceType?: ServiceType | null;
  inquiryId: string; date: string; customerName: string; contactInfo: string; email: string;
  details: string; category: string; quotedPrice: number; isFullyPaid: boolean; status: InqStatus;
}
interface Expense {
  expenseId: string; expDate: string; category: string; description: string; amount: number;
}

const TABS = [
  "DASHBOARD", "DAILY_SALES", "JOB_COSTING", "INVENTORY",
  "INQUIRIES", "EXPENSES", "PROFIT_ANALYSIS", "PAYROLL", "APPROVALS", "AUDIT_LOGS", "USERS", "CHANGE_PASSWORD",
] as const;
type Tab = (typeof TABS)[number];
const adminTabs: readonly Tab[] = ["PROFIT_ANALYSIS", "PAYROLL", "APPROVALS", "AUDIT_LOGS", "USERS"];

function viewHref(destination: Tab, search: string, requestId?: string) {
  const params = new URLSearchParams(search);
  if (destination === "DASHBOARD") params.delete("view");
  else params.set("view", destination.toLowerCase().replaceAll("_", "-"));
  if (requestId) params.set("request", requestId);
  else params.delete("request");
  return "?" + params.toString();
}

// ── shared ui primitives ────────────────────────────────────────────────────

function Modal({ title, onClose, onSubmit, children, submitLabel = "Save entry", isSubmitting = false, submitDisabled = false, className = "", formClassName = "", footerNote, stickyLayout = false }: {
  title: string; onClose: () => void; onSubmit: (e: React.FormEvent) => void; children: React.ReactNode;
  submitLabel?: string; isSubmitting?: boolean; submitDisabled?: boolean; className?: string; formClassName?: string; footerNote?: React.ReactNode; stickyLayout?: boolean;
}) {
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const handleFieldChange = (event: React.FormEvent<HTMLFormElement>) => {
    const control = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    if (typeof control.checkValidity !== "function" || !control.willValidate) return;
    const field = control.closest<HTMLElement>(".form-field");
    if (!field?.dataset.field) return;
    setFieldErrors(current => {
      const next = { ...current };
      if (control.validity.valid) delete next[field.dataset.field!];
      else next[field.dataset.field!] = control.validationMessage;
      return next;
    });
  };
  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (isSubmitting || submitDisabled) { event.preventDefault(); return; }
    const controls = Array.from(event.currentTarget.elements) as Array<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>;
    const invalid = controls.filter(control => control.willValidate && !control.validity.valid);
    if (invalid.length) {
      event.preventDefault();
      const next: Record<string, string> = {};
      for (const control of invalid) {
        const field = control.closest<HTMLElement>(".form-field");
        if (field?.dataset.field) next[field.dataset.field] = control.validationMessage;
      }
      setFieldErrors(next);
      const first = invalid[0];
      (first.closest(".form-field")?.querySelector<HTMLButtonElement>(".app-select-trigger") ?? first).focus();
      return;
    }
    onSubmit(event);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay backdrop-blur-sm">
      <div className={`bg-card border border-border rounded-xl w-full max-w-lg mx-4 shadow-2xl shadow-ink/30 max-h-[90dvh] flex flex-col ${className}`}>
        <div className="modal-header flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <span className="text-xl font-semibold">{title}</span>
          <Button variant="ghost" size="icon" aria-label="Close dialog" onClick={onClose} >
            <X size={16} />
          </Button>
        </div>
        <form noValidate onSubmit={handleFormSubmit} onChangeCapture={handleFieldChange} className={`${stickyLayout ? "modal-form-pinned" : "p-6 space-y-4 overflow-y-auto overscroll-contain"} ${formClassName}`}>
          <FieldErrorsContext.Provider value={fieldErrors}>{stickyLayout ? <div className="modal-scroll-body">{children}</div> : children}</FieldErrorsContext.Provider>
          <div className={stickyLayout ? "modal-pinned-footer" : "flex gap-3 pt-2"}>
            {stickyLayout && footerNote && <div className="costing-save-hint">{footerNote}</div>}
            <Button variant="secondary" type="button" onClick={onClose}
              className={stickyLayout ? "text-sm" : "flex-1 text-sm"}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting || submitDisabled}
              className={`${stickyLayout ? "" : "flex-1"} text-sm disabled:cursor-not-allowed`}>
              {isSubmitting ? "Saving…" : submitLabel}
            </Button>
          </div>
          {!stickyLayout && footerNote && <div className="modal-footer-note">{footerNote}</div>}
        </form>
      </div>
    </div>
  );
}

const FieldErrorsContext = createContext<Record<string, string>>({});
function requiresValue(node: React.ReactNode): boolean {
  return Children.toArray(node).some(child => isValidElement<{ required?: boolean; children?: React.ReactNode }>(child) && (child.props.required || requiresValue(child.props.children)));
}
function FF({ label, children, helper }: { label: string; children: React.ReactNode; helper?: string }) {
  const fieldErrors = useContext(FieldErrorsContext);
  const fieldKey = sentenceCase(label);
  const error = fieldErrors[fieldKey];
  const required = requiresValue(children);
  const id = useId();
  let controlId: string | undefined;
  const bindControl = (nodes: React.ReactNode): React.ReactNode => Children.map(nodes, node => {
    if (controlId || !isValidElement<React.HTMLAttributes<HTMLElement>>(node)) return node;
    if (["input", "textarea", ContactInput, CurrencyInput, DatePicker, SelectField].some(type => type === node.type)) {
      controlId = node.props.id ?? id;
      const describedBy = [node.props["aria-describedby"], helper && id + "-hint", error && id + "-error"].filter(Boolean).join(" ");
      return cloneElement(node, { id: controlId, "aria-describedby": describedBy || undefined, "aria-invalid": error ? true : node.props["aria-invalid"] });
    }
    if ((typeof node.type === "string" || node.type === Fragment) && node.props.children) {
      return cloneElement(node, {}, bindControl(node.props.children));
    }
    return node;
  });
  const content = bindControl(children);
  const Label = controlId ? "label" : "span";
  return (
    <div className="form-field" data-field={fieldKey}>
      <Label htmlFor={controlId} className="block text-xs font-sans text-muted-foreground section-label mb-1">{fieldKey}{required && <span className="required-marker" aria-hidden="true"> *</span>}</Label>
      {content}
      {helper && <p id={id + "-hint"} className="mt-1 text-xs text-muted-foreground">{helper}</p>}
      {error && <p id={id + "-error"} className="field-error" role="alert">{error}</p>}
    </div>
  );
}

// Input/select base class – light: white bg, dark: near-black bg
const ic = [
  "w-full rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring",
  "bg-card ",
  "border border-border",
  "text-foreground",
  "placeholder:text-muted-foreground",
  "focus:border-ring",
].join(" ");

function SearchBar({ value, onChange, placeholder, className = "w-64" }: {
  value: string; onChange: (v: string) => void; placeholder: string; className?: string;
}) {
  return (
    <div className="relative">
      <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
      <input
        value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className={`h-9 pl-8 pr-3 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-ring focus:border-ring bg-card border border-border text-foreground placeholder:text-muted-foreground ${className}`}
      />
    </div>
  );
}

function AddBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <Button variant="primary" type="button" onClick={onClick}
      className="flex items-center gap-2 text-sm">
      <Plus size={13} /> {label}
    </Button>
  );
}

function AddStockChangeButton({ onClick, compact = false }: { onClick: () => void; compact?: boolean }) {
  return <Button variant={compact ? "secondary" : "primary"} size={compact ? "sm" : "default"}
    onClick={event => { event.stopPropagation(); onClick(); }}>
    <Plus size={16} aria-hidden="true" />{compact ? "Add stock" : "Add stock change"}
  </Button>;
}

// Table primitives – both light and dark adaptive
const thc = [
  "px-3 py-2.5 text-left text-xs text-muted-foreground section-label font-medium whitespace-nowrap border-r border-border/50 last:border-r-0",
  "bg-muted/60",
  "border-b border-border",
].join(" ");

const tdc = [
  "px-3 py-2.5 text-xs whitespace-nowrap border-t border-border border-r border-border/50 last:border-r-0",
  "text-foreground/80",
].join(" ");

const tdr = tdc + " text-right tabular-nums";

function TRow({ children, onClick, instant = false }: { children: React.ReactNode; onClick?: () => void; instant?: boolean }) {
  return (
    <tr onClick={e => { if (onClick && !(e.target as Element).closest("button, a, input, select, textarea, label")) onClick(); }} className={`hover:bg-muted/40 dark:hover:bg-muted/25 ${instant ? "" : "transition-colors"} ${onClick ? "cursor-pointer" : ""}`}>
      {children}
    </tr>
  );
}

type SortSpec = { key: string; direction: 1 | -1 };
function sortRecords<T extends object>(rows: T[], sort: SortSpec): T[] {
  return [...rows].sort((a, b) => {
    const left = (a as any)[sort.key];
    const right = (b as any)[sort.key];
    const comparison = typeof left === "number" && typeof right === "number"
      ? left - right
      : String(left ?? "").localeCompare(String(right ?? ""), undefined, { numeric: true, sensitivity: "base" });
    return comparison * sort.direction;
  });
}

function SortableHeader({ label, sortKey, sort, onSort, align = "left" }: {
  label: string; sortKey: string; sort: SortSpec; onSort: (key: string) => void; align?: "left" | "right";
}) {
  const active = sort.key === sortKey;
  return <th className={thc + (align === "right" ? " text-right" : "")} aria-sort={active ? (sort.direction === 1 ? "ascending" : "descending") : "none"}>
    <Button variant="ghost" type="button" onClick={() => onSort(sortKey)} className={`h-auto gap-1.5 px-0 text-xs ${align === "right" ? "ml-auto justify-end" : "justify-start"}`}>
      {sortKey === "staffId" ? label : sentenceCase(label)}{active ? (sort.direction === 1 ? <ChevronUp size={13} /> : <ChevronDown size={13} />) : <ArrowUpDown size={12} className="opacity-40" />}
    </Button>
  </th>;
}

function BrandLogo({ className = "" }: { className?: string }) {
  const [failed, setFailed] = useState(false);
  return failed
    ? <div className={`rounded-xl bg-primary text-primary-foreground flex items-center justify-center ${className}`}><Crown size={20} /></div>
    : <img src={goldsmithLogo} alt="Nilo's Goldsmith" width={2048} height={2048} onError={() => setFailed(true)} className={`rounded-xl object-contain bg-card ${className}`} />;
}

function TableWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-xs font-sans min-w-max">{children}</table>
    </div>
  );
}

function EmptyRow({ cols }: { cols: number }) {
  return (
    <tr>
      <td colSpan={cols} className="px-4 py-8 text-center text-muted-foreground text-xs">
        No matching records
      </td>
    </tr>
  );
}

// ── recharts helpers ────────────────────────────────────────────────────────
const ChartTip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  const tipLabel = payload[0]?.payload?.period ?? label;
  return (
    <div className="bg-card border border-border rounded-lg p-3 shadow-xl text-xs font-sans">
      <p className="text-muted-foreground mb-2 section-label text-xs">{tipLabel}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.color }} className="tabular-nums">
          {p.name}: {php(p.value)}
        </p>
      ))}
    </div>
  );
};

// ── dashboard view ─────────────────────────────────────────────────────────
// ── daily sales ─────────────────────────────────────────────────────────────
function DailySalesView({ sales, jobCosts, onUpdate, onDelete, onJobs, isAdmin }: { sales: Sale[]; jobCosts: JobCost[]; onUpdate: (s: Sale) => void; onDelete: (id: string) => void; onJobs: () => void; isAdmin: boolean }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortSpec>({ key: "date", direction: -1 });
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<string | null>(null);
  const tableScroll = useRef<HTMLDivElement>(null);
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);
  const changeJobStatus = async (sale: Sale, jobStatus: string) => {
    if (updatingStatus) return;
    setUpdatingStatus(sale.invoiceId);
    try {
      const response = await apiFetch(`${BASE_URL}/sales/${encodeURIComponent(sale.invoiceId)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobStatus: jobStatus.toUpperCase().replaceAll(" ", "_") })
      });
      const saved = await response.json();
      if (response.status === 202) { alert(saved.message); return; }
      if (!response.ok) throw new Error(saved.error ?? "Job status could not be updated.");
      const updated = normalizeSale(saved);
      onUpdate(updated);
    } catch (error: any) { alert(error.message ?? "Job status could not be updated."); }
    finally { setUpdatingStatus(null); }
  };

  const toggleSort = (key: string) => setSort(s => ({ key, direction: s.key === key ? (s.direction === 1 ? -1 : 1) : 1 }));
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [form, setForm] = useState({ invoiceId: "", empId: "", date: "", clientName: "", contactNum: "", email: "", serviceType: "Custom" as ServiceType, price: "", payment: "" });
  const [staff, setStaff] = useState<{ empId: string; empName: string }[]>([]);
  const [staffError, setStaffError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setStaffError(false);
    apiFetch(`${BASE_URL}/job-cost/staff`, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      setStaff(await response.json());
    }).catch(() => { if (!controller.signal.aborted) setStaffError(true); });
    return () => controller.abort();
  }, []);
  const editingLoyverse = editingId?.startsWith("LV-") === true;
  const paymentSummary = salePaymentSummary(form.price, form.payment);
  const [lastUpdate, setLastUpdate] = useState<{ actorRole: string; createdAt: string } | null>(null);
  const [lastUpdateLoading, setLastUpdateLoading] = useState(false);
  const [lastUpdateError, setLastUpdateError] = useState(false);
  useEffect(() => {
    if (!open || !editingId) return;
    let active = true;
    setLastUpdate(null); setLastUpdateLoading(true); setLastUpdateError(false);
    apiFetch(`${BASE_URL}/sales/${encodeURIComponent(editingId)}/last-update`).then(async response => {
      if (!response.ok) throw new Error("Last update unavailable.");
      const data = await response.json();
      if (active) setLastUpdate(data.lastUpdate ?? null);
    }).catch(() => { if (active) setLastUpdateError(true); })
      .finally(() => { if (active) setLastUpdateLoading(false); });
    return () => { active = false; };
  }, [open, editingId]);

  const salesWithStaff = useMemo(() => {
    const staffNames = new Map(staff.map(person => [person.empId, person.empName]));
    for (const job of jobCosts) {
      if (job.empId && job.staffName && !staffNames.has(job.empId)) staffNames.set(job.empId, job.staffName);
    }
    const jobsById = new Map(jobCosts.map(job => [job.jobCostId, job]));
    const jobsByInvoice = new Map(jobCosts.map(job => [job.invoiceId, job]));
    return sales.map(sale => {
      const job = jobsById.get(sale.jobCostId ?? "") ?? jobsByInvoice.get(sale.invoiceId);
      const staffId = sale.empId ?? job?.empId ?? "";
      const jobStatus = sale.jobStatus ?? job?.status ?? "Finished";
      return {
        ...sale,
        staffId,
        staffName: staffNames.get(staffId) || "",
        jobStatus,
        jobStatusSort: pickupLabel(jobStatus),
        paymentStatusSort: paymentStatus(sale.price, sale.payment),
      };
    });
  }, [sales, jobCosts, staff]);
  const invalidRange = !!startDate && !!endDate && startDate > endDate;
  const hasBalance = (balance: number) => roundTwo(balance) > 0;
  const categories = ["All", "Repair", "Custom", "Cleaning", "Resize"];
  const query = q.trim().toLowerCase();
  const matchingSales = salesWithStaff.filter(s =>
    (!startDate || s.date >= startDate) && (!endDate || s.date <= endDate) &&
    (!unpaidOnly || hasBalance(s.balance)) &&
    [s.clientName, s.invoiceId, formatInvoiceNumber(s.invoiceId), s.serviceType, s.status, s.staffName, s.staffId].some(value => value.toLowerCase().includes(query))
  );
  const categorySales = matchingSales.filter(s => typeFilter === "All" || s.serviceType === typeFilter);
  const showJobStatus = categorySales.some(s => s.jobStatus !== "Finished");
  const filtered = sortRecords(categorySales, !showJobStatus && sort.key === "jobStatusSort" ? { key: "date", direction: -1 } : sort);
  const dateHeading = filtered.length > 0 && filtered.every(s => !s.invoiceId.startsWith("LV-") && s.status !== "Pending") ? "Finished" : "Sale date";
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visibleSales = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => {
    if (tableScroll.current) tableScroll.current.scrollTop = 0;
  }, [currentPage, pageSize, typeFilter, unpaidOnly, query, startDate, endDate, sort]);
  const selectedSale = salesWithStaff.find(sale => sale.invoiceId === selectedInvoice);
  const invoicePayments = selectedSale?.payments?.length ? selectedSale.payments
    : selectedSale && selectedSale.payment > 0 ? [{ amount: selectedSale.payment, paidAt: selectedSale.date }] : [];
  const totalSales = filtered.reduce((sum, sale) => sum + sale.price, 0);
  const collected = filtered.reduce((sum, sale) => sum + sale.payment, 0);
  const outstanding = filtered.reduce((sum, sale) => sum + sale.balance, 0);
  const selectedJob = selectedSale ? jobCosts.find(job => job.jobCostId === selectedSale.jobCostId || job.invoiceId === selectedSale.invoiceId) : undefined;
  const balanceValue = (balance: number) => !hasBalance(balance) ? <span className="text-muted-foreground">—</span> : <span className="text-warning tabular-nums">{php(balance)}</span>;
  const downloadCsv = () => {
    const cell = (value: string | number) => { const raw = String(value); const safe = /^[=+@\-]/.test(raw) ? `'${raw}` : raw; return `"${safe.replaceAll('"', '""')}"`; };
    const rows = [["Date", "Invoice", "Client", "Contact", "Service type", "Staff", "Total", "Collected", "Balance", "Status"], ...filtered.map(s => [s.date, formatInvoiceNumber(s.invoiceId), s.clientName, s.contactNum, s.serviceType, s.staffName, s.price.toFixed(2), s.payment.toFixed(2), s.balance.toFixed(2), s.status])];
    const url = URL.createObjectURL(new Blob([rows.map(row => row.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a"); link.href = url; link.download = `sales-${startDate || "all"}-${endDate || "dates"}.csv`; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const resetForm = () => setForm({ invoiceId: "", empId: "", date: todayISO(), clientName: "", contactNum: "", email: "", serviceType: "Custom", price: "", payment: "" });
  const closeModal = () => { setOpen(false); setEditingId(null); resetForm(); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      if (!editingId) throw new Error("Finish an approved job costing to create a Daily Sales entry.");
      const price = Number(form.price); const payment = Number(form.payment);
      if (form.email.trim() && !isValidEmail(form.email)) throw new Error("Enter a valid customer email address.");
      if (form.contactNum && !isValidPHContact(form.contactNum)) throw new Error("Enter a valid Philippine contact number (11 digits starting with 09).");
      if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(payment) || payment < 0 || payment > price) throw new Error("Payment must be zero or greater and no greater than the total price.");
      const response = await apiFetch(`${BASE_URL}/sales/${encodeURIComponent(editingId)}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: form.invoiceId, date: form.date, serviceType: form.serviceType, price,
          payment, ...(form.empId !== salesWithStaff.find(sale => sale.invoiceId === editingId)?.staffId ? { empId: form.empId } : {}), clientName: titleCase(form.clientName), contactNum: form.contactNum, email: form.email.trim()
        })
      });
      const saved = await response.json();
      if (response.status === 202) { alert(saved.message); closeModal(); setIsSubmitting(false); submittingRef.current = false; return; }
      if (!response.ok) throw new Error(saved.error ?? "Sale could not be saved");
      onUpdate(normalizeSale(saved));
    } catch (error) { alert(error instanceof Error ? error.message : "Sale could not be saved"); setIsSubmitting(false); submittingRef.current = false; return; }
    closeModal();
    setIsSubmitting(false);
    submittingRef.current = false;
  };

  const editSale = (sale: (typeof salesWithStaff)[number]) => {
    setSelectedInvoice(null);
    setEditingId(sale.invoiceId);
    setForm({ invoiceId: sale.invoiceId, empId: sale.staffId, date: sale.date, clientName: sale.clientName, contactNum: sale.contactNum, email: sale.email ?? "", serviceType: sale.serviceType, price: String(sale.price), payment: String(sale.payment) });
    setOpen(true);
  };

  const jobStatusControl = (sale: (typeof salesWithStaff)[number]) => {
    const pill = <StatusPill status={sale.jobStatusSort} ledger />;
    if (!sale.jobCostId) return pill;
    return <span className="inline-flex" onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
      <SelectField aria-label={`Job status for ${formatInvoiceNumber(sale.invoiceId)}`} title="Change job status" className="sales-status-trigger" menuClassName="record-menu sales-status-menu" triggerContent={pill} value={sale.jobStatus} disabled={updatingStatus !== null} onValueChange={value => changeJobStatus(sale, value)}>
        {["In Progress", "Ready for Pickup", "Released", "Finished"].map(status => <SelectOption key={status} value={status}><StatusPill status={status} ledger /></SelectOption>)}
      </SelectField>
    </span>;
  };

  return <div className="space-y-4">
    <PageHeader title="Sales" description="Sales from approved job costing and Loyverse imports." action={<div className="expense-filters">
      <DateRangePicker startDate={startDate} endDate={endDate} onChange={(start, end) => { setStartDate(start); setEndDate(end); setPage(1); }} label="Sales date range" />
      <Button variant="secondary" onClick={downloadCsv} disabled={!filtered.length || invalidRange}><Download size={16} />Export CSV</Button>
    </div>} />
    {invalidRange && <p role="alert" className="text-sm text-danger">The end date must be on or after the start date.</p>}
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Sales summary for current filters">
      {[{ label: "Total sales", value: totalSales }, { label: "Collected", value: collected }].map(item => <div key={item.label} className="rounded-xl border border-border bg-card p-4"><div className="text-xs text-muted-foreground">{item.label}</div><div className="mt-1 text-xl font-semibold tabular-nums">{php(item.value)}</div></div>)}
      <div className="rounded-xl border border-border bg-card p-4"><div className="text-xs text-muted-foreground">Outstanding balance</div><div className="mt-1 text-xl font-semibold tabular-nums">{balanceValue(outstanding)}</div></div>
      <div className="rounded-xl border border-border bg-card p-4"><div className="text-xs text-muted-foreground">Number of invoices</div><div className="mt-1 text-xl font-semibold tabular-nums">{filtered.length.toLocaleString()}</div></div>
    </section>
    <div className="record-panel">
      <div className="record-toolbar">
        <div className="record-tabs" role="group" aria-label="Filter sales by payment">
          <button type="button" aria-pressed={!unpaidOnly} onClick={() => { setUnpaidOnly(false); setPage(1); }}>All</button>
          <button type="button" aria-pressed={unpaidOnly} onClick={() => { setUnpaidOnly(true); setPage(1); }}>Unpaid only</button>
        </div>
        <div className="record-search">
          <SearchBar value={q} onChange={value => { setQ(value); setPage(1); }} placeholder="Search..." className="w-full" />
        </div>
        <div className="record-controls">
          <RecordMenu label="Filter" kind="filter">
            <RecordOptions label="Service type" value={typeFilter} options={categories.map(type => [type, type])}
              onChange={type => { setTypeFilter(type); setPage(1); }} />
          </RecordMenu>
          <RecordMenu label="Sort" kind="sort">
            <RecordOptions label="Alphabetically" value={sort.key === "clientName" ? String(sort.direction) : ""} options={[["1", "A to Z"], ["-1", "Z to A"]]}
              onChange={direction => setSort({ key: "clientName", direction: direction === "1" ? 1 : -1 })} />
            <RecordOptions label="By date" value={sort.key === "date" ? String(sort.direction) : ""} options={[["-1", "Newest to oldest"], ["1", "Oldest to newest"]]}
              onChange={direction => setSort({ key: "date", direction: direction === "1" ? 1 : -1 })} />
          </RecordMenu>
        </div>
      </div>
      <div ref={tableScroll} className="sales-table-scroll record-table" role="region" aria-label="Sales table" tabIndex={0}><table className="w-full min-w-[1020px] text-xs font-sans">
        <thead className="sticky top-0 z-10"><tr>
          <th className={thc} scope="col" aria-sort={["clientName", "contactNum"].includes(sort.key) ? sort.direction === 1 ? "ascending" : "descending" : "none"}><div className="record-header-pair"><button type="button" onClick={() => toggleSort("clientName")}>Client {sort.key === "clientName" && (sort.direction === 1 ? "↑" : "↓")}</button><button type="button" onClick={() => toggleSort("contactNum")}>Contact {sort.key === "contactNum" && (sort.direction === 1 ? "↑" : "↓")}</button></div></th>
          {[[dateHeading, "date"], ["Invoice #", "invoiceId"], ["Service type", "serviceType"], ["Staff", "staffName"]].map(([h, k]) => <SortableHeader key={h} label={h} sortKey={k} sort={sort} onSort={toggleSort} />)}
          {[["Total price", "price"], ["Collected", "payment"], ["Balance", "balance"]].map(([h, k]) => <SortableHeader key={h} label={h} sortKey={k} sort={sort} onSort={toggleSort} align="right" />)}
          {showJobStatus && <SortableHeader label="Job status" sortKey="jobStatusSort" sort={sort} onSort={toggleSort} />}<SortableHeader label="Payment" sortKey="paymentStatusSort" sort={sort} onSort={toggleSort} /><th className={thc} scope="col"><span className="sr-only">Actions</span></th>
        </tr></thead>
        <tbody>{visibleSales.map(s => <TRow key={s.id} onClick={() => setSelectedInvoice(s.invoiceId)}>
          <td className={tdc}><span className="record-title">{s.clientName}</span><span className="record-meta">{formatContact(s.contactNum)}</span></td>
          <td className={tdc}>{fmtDate(s.date)}</td>
          <td className={tdc + " text-muted-foreground"}>{formatInvoiceNumber(s.invoiceId)}</td>
          <td className={tdc + " h-11 !py-1"}>{sentenceCase(s.serviceType)}</td>
          <td className={tdc}>{s.staffName || "—"}</td>
          <td className={tdr + " h-11 !py-1"}>{php(s.price)}</td><td className={tdr + " h-11 !py-1"}>{php(s.payment)}</td><td className={tdr + " h-11 !py-1"}>{balanceValue(s.balance)}</td>
          {showJobStatus && <td className={tdc + " h-11 !py-1"}>{jobStatusControl(s)}</td>}
          <td className={tdc + " h-11 !py-1"}><StatusPill status={s.paymentStatusSort} ledger /></td>
          <td className={tdc}><div className="record-actions">
            <Button variant="ghost" className="record-action" aria-label={`View invoice ${formatInvoiceNumber(s.invoiceId)}`} onClick={event => { event.stopPropagation(); setSelectedInvoice(s.invoiceId); }}>View details</Button>
            <RecordMenu label={`Actions for invoice ${formatInvoiceNumber(s.invoiceId)}`} kind="actions">
              <DropdownMenuItem onSelect={() => editSale(s)}><PenSquare />Edit invoice</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => onDelete(s.id)}><Trash2 />Delete invoice</DropdownMenuItem>
            </RecordMenu>
          </div></td>
        </TRow>)}{!visibleSales.length && <EmptyRow cols={showJobStatus ? 11 : 10} />}</tbody>
      </table></div>
    </div>
    <div className="expense-pagination"><p role="status">Showing {visibleSales.length.toLocaleString()} of {filtered.length.toLocaleString()}</p><div className="pagination-size">Rows per page <SelectField aria-label="Rows per page" value={pageSize} onValueChange={value => { setPageSize(Number(value)); setPage(1); }}>{[10, 25, 50, 100].map(size => <SelectOption key={size} value={size}>{size}</SelectOption>)}</SelectField></div><Button variant="secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</Button><span>Page {currentPage} of {pages}</span><Button variant="secondary" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Next</Button></div>
    <Sheet open={!!selectedSale} onOpenChange={open => { if (!open) setSelectedInvoice(null); }}>
      <SheetContent className="record-drawer w-full sm:max-w-lg">
        {selectedSale && <>
          <SheetHeader className="record-drawer-header">
            <SheetTitle className="text-xl">Invoice {formatInvoiceNumber(selectedSale.invoiceId)}</SheetTitle>
            <SheetDescription>{fmtDate(selectedSale.date)} · {sentenceCase(selectedSale.serviceType)}</SheetDescription>
            <div className="record-drawer-status"><StatusPill status={paymentStatus(selectedSale.price, selectedSale.payment)} ledger /></div>
          </SheetHeader>
          <div className="record-drawer-body">
            <section className="record-drawer-summary">
              <h3>Invoice summary</h3>
              <dl className="record-drawer-fields">
                <div className="record-drawer-total"><dt>Total</dt><dd>{php(selectedSale.price)}</dd></div>
                <div><dt>Collected</dt><dd>{php(selectedSale.payment)}</dd></div>
                <div><dt>Balance</dt><dd>{balanceValue(selectedSale.balance)}</dd></div>
                <div><dt>Job status</dt><dd>{jobStatusControl(selectedSale)}</dd></div>
              </dl>
            </section>
            <section>
              <h3>Client information</h3>
              <dl className="record-drawer-fields">
                <div><dt>Client</dt><dd>{selectedSale.clientName || "—"}</dd></div>
                <div><dt>Contact</dt><dd>{formatContact(selectedSale.contactNum)}</dd></div>
                <div><dt>Email</dt><dd>{selectedSale.email || "—"}</dd></div>
                <div><dt>Staff</dt><dd>{selectedSale.staffName || (selectedSale.staffId ? "Name unavailable" : "Unassigned")}</dd></div>
                {selectedSale.loyverseModifier && <div><dt>Loyverse modifier</dt><dd>{selectedSale.loyverseModifier}</dd></div>}
              </dl>
            </section>
            <section>
              <h3>Payment history</h3>
              {invoicePayments.length ? <ul className="record-drawer-payments">{invoicePayments.map((payment, index) =>
                <li key={`${payment.paidAt ?? "undated"}-${index}`}><span>{payment.paidAt ? fmtDate(payment.paidAt) : "Date unavailable"}</span><strong>{php(payment.amount)}</strong></li>
              )}</ul> : <p className="record-drawer-note">No payments recorded yet.</p>}
            </section>
            <section>
              <div className="flex items-center justify-between gap-3">
                <h3>Linked job costing</h3>
                {selectedJob && <Button variant="ghost" className="record-action" onClick={onJobs}>Open jobs</Button>}
              </div>
              {selectedJob ? <dl className="record-drawer-fields">
                <div><dt>Job ID</dt><dd>{selectedJob.jobCostId}</dd></div>
                <div><dt>Item</dt><dd>{selectedJob.itemName || "—"}</dd></div>
                <div><dt>Job cost</dt><dd>{php(selectedJob.totalCost)}</dd></div>
                <div><dt>Profit</dt><dd>{php(selectedJob.profit)}</dd></div>
              </dl> : <p className="record-drawer-note">No linked job costing record.</p>}
            </section>
          </div>
          <SheetFooter className="record-drawer-footer">
            <Button variant="ghost" className="record-action sales-delete" onClick={() => { setSelectedInvoice(null); onDelete(selectedSale.id); }}><Trash2 size={16} strokeWidth={1.5} />Delete sale</Button>
            <Button variant="ghost" className="record-action record-action-active" onClick={() => editSale(selectedSale)}><PenSquare size={16} strokeWidth={1.5} />Edit sale</Button>
          </SheetFooter>
        </>}
      </SheetContent>
    </Sheet>
    {open && (
      <Modal title="Edit sale" onClose={closeModal} onSubmit={submit} submitLabel={isAdmin ? "Update sale" : "Request update"} isSubmitting={isSubmitting} submitDisabled={!paymentSummary.valid || !form.date || (!editingLoyverse && !form.empId)}
        footerNote={lastUpdateLoading ? "Loading last update…" : lastUpdateError ? "Last update unavailable" : lastUpdate ? <time dateTime={lastUpdate.createdAt} title={new Date(lastUpdate.createdAt).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "medium" })}>Last updated by {lastUpdate.actorRole.toLowerCase()} · {relativeTime(lastUpdate.createdAt)}</time> : "No update recorded"}>
        {!isAdmin && <p className="sale-approval-banner" role="note"><Info size={16} aria-hidden="true" />Changes will be sent to an admin for approval</p>}
        <fieldset className="sale-edit-group" disabled={isSubmitting}><legend>Client</legend>
          <div className="grid grid-cols-2 gap-4">
            <FF label="Invoice #"><input aria-label="Invoice number" className={ic} value={formatInvoiceNumber(form.invoiceId)} readOnly /></FF>
            <FF label="Client name"><input aria-label="Client name" className={ic} value={form.clientName} readOnly /></FF>
            <div className="col-span-2"><FF label="Contact #"><ContactInput className={ic} value={form.contactNum} onChange={contactNum => setForm(f => ({ ...f, contactNum }))} /></FF></div>
          </div>
        </fieldset>
        <fieldset className="sale-edit-group" disabled={isSubmitting}><legend>Payment</legend>
          <div className="grid grid-cols-2 gap-4">
            <FF label="Service type"><SelectField aria-label="Service type" value={form.serviceType} onValueChange={value => setForm(f => ({ ...f, serviceType: value as ServiceType }))}>
              {(Object.keys(SERVICE_RULES) as ServiceType[]).map(t => <SelectOption key={t} value={t}>{t}</SelectOption>)}
            </SelectField></FF>
            <FF label="Date"><DatePicker value={form.date} max={todayISO()} onChange={date => setForm(f => ({ ...f, date }))} label="Sale date" disabled={isSubmitting} /></FF>
            <div className="col-span-2"><FF label="Staff" helper={staffError ? "Staff list could not be loaded." : undefined}>
              <SelectField aria-label="Staff" value={form.empId} onValueChange={value => setForm(current => ({ ...current, empId: value }))} required={!editingLoyverse} placeholder="Select staff">

                {form.empId && !staff.some(person => person.empId === form.empId) && <SelectOption value={form.empId}>{salesWithStaff.find(sale => sale.invoiceId === editingId)?.staffName || "Name unavailable"}</SelectOption>}
                {staff.map(person => <SelectOption key={person.empId} value={person.empId}>{person.empName}</SelectOption>)}
              </SelectField>
            </FF></div>
            <FF label="Total price"><CurrencyInput aria-label="Total price" className={ic} value={form.price} onChange={price => setForm(f => ({ ...f, price }))} placeholder="0.00" required />{form.price && Number(form.price) <= 0 && <p className="field-error" role="alert">Total price must be greater than zero.</p>}</FF>
            <FF label="Payment"><CurrencyInput aria-label="Payment" className={ic} value={form.payment} onChange={payment => setForm(f => ({ ...f, payment }))} placeholder="0.00" aria-invalid={!!paymentSummary.paymentError} aria-describedby={paymentSummary.paymentError ? "sale-payment-error" : undefined} />{paymentSummary.paymentError && <p id="sale-payment-error" className="field-error" role="alert">{paymentSummary.paymentError}</p>}</FF>
          </div>
        </fieldset>
        <div role="status" aria-live="polite" className={`sale-balance-summary ${paymentSummary.valid ? paymentSummary.balance > 0 ? "sale-balance-unpaid" : "sale-balance-paid" : ""}`}>
          {paymentSummary.valid ? <>Balance <strong>{php(paymentSummary.balance)}</strong><span aria-hidden="true"> · </span>{paymentSummary.balance > 0 ? "Unpaid" : "Paid in full"}</> : "Enter a valid total price and payment to see the balance."}
        </div>
      </Modal>
    )}
  </div>;
}

// ── job costing ─────────────────────────────────────────────────────────────
function JobCostingView({ isAdmin, jobCosts, inquiries, inventory, goldRate, selectedInquiryId, clearSelectedInquiry, onAdd, onUpdate, onDelete, onApprove, onReady, onFinish }: {
  isAdmin: boolean; jobCosts: JobCost[]; inquiries: Inquiry[]; selectedInquiryId: string | null; clearSelectedInquiry: () => void;
  inventory: InvEntry[]; goldRate: number | null;
  onAdd: (j: JobCost) => void; onUpdate: (j: JobCost) => void; onDelete: (j: JobCost) => void; onFinish: (j: JobCost, materials: { referenceId: string; quantity: number }[]) => Promise<void>;
  onApprove: (j: JobCost) => void; onReady: (j: JobCost) => void;
}) {
  const [open, setOpen] = useState(false);
  const [changingServiceType, setChangingServiceType] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stockServerError, setStockServerError] = useState("");
  const [costFormError, setCostFormError] = useState("");
  const [finishTarget, setFinishTarget] = useState<JobCost | null>(null);
  const submittingRef = useRef(false);
  const pendingInquiries = inquiries.filter(i => i.status === "Pending");
  const blankForm = () => ({ inquiryId: "", invoiceId: "", clientName: "", itemName: "", deadline: "", contactNum: "", empId: "", serviceType: "Custom" as ServiceType, goldSourceId: "", goldUsed: "", goldScrap: "", goldCostPerG: "", commissionGoldRate: "", stoneCost: "", sellingPrice: "" });
  const [form, setForm] = useState(blankForm);
  const [staff, setStaff] = useState<{ empId: string; empName: string; empRole: string }[]>([]);
  const [staffError, setStaffError] = useState("");
  const [staffLoading, setStaffLoading] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setStaff([]);
    setStaffError("");
    setStaffLoading(true);
    apiFetch(`${BASE_URL}/job-cost/staff`, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error("Staff list could not be loaded.");
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid staff list.");
      if (!controller.signal.aborted) setStaff(data);
    }).catch(() => {
      if (!controller.signal.aborted) setStaffError("Staff list could not be loaded. Reopen the form to try again.");
    }).finally(() => {
      if (!controller.signal.aborted) setStaffLoading(false);
    });
    return () => controller.abort();
  }, [open]);
  useEffect(() => {
    if (!selectedInquiryId) return;
    const inquiry = pendingInquiries.find(item => item.inquiryId === selectedInquiryId);
    clearSelectedInquiry();
    if (!inquiry) { notify("This inquiry is no longer available for costing."); return; }
    setEditingId(null);
    setChangingServiceType(false); setStockServerError(""); setCostFormError("");
    setForm(applyInquiryToCosting(blankForm(), inquiry));
    setOpen(true);
  }, [selectedInquiryId]);

  const resetForm = () => { setChangingServiceType(false); setStockServerError(""); setCostFormError(""); setForm(blankForm()); };
  const goldSources = useMemo(() => goldStockSources(inventory, editingId), [inventory, editingId]);
  const customerGold = form.goldSourceId === "CUSTOMER_GOLD";
  const selectedGoldSource = goldSources.find(source => source.referenceId === form.goldSourceId);
  const rules = SERVICE_RULES[form.serviceType];
  const goldSourceRequired = form.serviceType === "Custom";
  const existingJob = editingId ? jobCosts.find(job => job.jobCostId === editingId) : undefined;
  const linkedInquiry = inquiries.find(inquiry => inquiry.inquiryId === form.inquiryId);
  const savedQuote = existingJob
    ? existingJob.hasInquiryQuote ? existingJob.quotedPrice : optionalCostValue(form.sellingPrice)
    : linkedInquiry?.quotedPrice;
  const laborCostInput = quotedLaborCost(savedQuote);
  const historicalStaff = existingJob?.empId && !staff.some(person => person.empId === existingJob.empId);
  const validStaff = !!form.empId && (form.empId === existingJob?.empId || staff.some(person => person.empId === form.empId));
  const sourceInUse = goldSourceRequired || !!form.goldSourceId;
  const scrapWeight = rules.scrap ? form.goldScrap : "";
  const stockError = rules.gold ? goldStockError(form.goldUsed, scrapWeight, selectedGoldSource, customerGold || !sourceInUse) : "";
  const live = costingSummary(form.goldUsed, form.goldScrap, form.goldCostPerG, form.stoneCost, laborCostInput, form.sellingPrice, form.serviceType);
  const requiresMaterialRate = rules.gold && !!selectedGoldSource;
  const missingSource = goldSourceRequired && !form.goldSourceId;
  const missingWeight = rules.gold && sourceInUse && !form.goldUsed.trim();
  const missingRate = requiresMaterialRate && !(Number(form.goldCostPerG) > 0);
  const stockWarning = rules.gold && rules.scrap ? materialStockWarning(form.goldUsed, scrapWeight, selectedGoldSource) : "";
  const sellingPrice = Number(form.sellingPrice);
  const validSellingPrice = Number.isFinite(sellingPrice) && sellingPrice > 0;
  const materialsEntered = !rules.gold || (!stockError && !missingRate && (
    Boolean(form.goldUsed.trim() || scrapWeight.trim() || (rules.stone && form.stoneCost.trim()))
  ));
  const liveMargin = materialsEntered && validSellingPrice ? live.margin : null;
  const weightError = stockError && !missingSource && (form.goldSourceId || form.goldUsed.trim() || scrapWeight.trim()) ? stockError : "";
  const saveHint = missingSource && missingWeight ? "Select a material source and enter grams used."
    : missingSource ? "Select a material source."
    : missingWeight ? "Enter grams used."
    : stockServerError || stockError ? "Resolve the material stock error to save."
    : missingRate ? "Enter a material cost per gram greater than zero."
    : !validStaff ? staffLoading ? "Loading staff…" : "Select assigned staff."
    : !validSellingPrice ? "Enter a selling price greater than zero."
    : "";
  const updateGold = (changes: Partial<typeof form>) => { setStockServerError(""); setCostFormError(""); setForm(current => ({ ...current, ...changes })); };
  const editJob = (j: JobCost) => {
    setStockServerError(""); setCostFormError("");
    setChangingServiceType(false);
    setEditingId(j.jobCostId);
    setForm({ inquiryId: j.inquiryId ?? "", invoiceId: j.invoiceId, clientName: j.clientName, itemName: j.itemName, deadline: j.deadline, contactNum: j.sale?.contactNum ?? "", empId: j.empId ?? "", serviceType: j.serviceType, goldSourceId: j.customerGold ? "CUSTOMER_GOLD" : jobMaterialSource(inventory, j)?.referenceId ?? "", goldUsed: String(j.goldUsed), goldScrap: String(j.goldScrap), goldCostPerG: String(j.goldCostPerG), commissionGoldRate: j.commissionGoldRate == null ? "" : String(j.commissionGoldRate), stoneCost: j.stoneCost == null ? "" : String(j.stoneCost), sellingPrice: String(j.sellingPrice) });
    setOpen(true);
  };
  const closeModal = () => { setOpen(false); setEditingId(null); resetForm(); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || saveHint) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    const goldUsed = form.goldUsed || "0";
    const goldScrap = form.goldScrap || "0";
    const goldCostPerG = rules.gold ? roundTwo(form.goldCostPerG) : 0;
    const stoneCost = rules.stone ? optionalCostValue(form.stoneCost) : null;
    const laborCost = roundTwo(laborCostInput);
    const sellingPrice = roundTwo(form.sellingPrice);
    if (!Number.isFinite(laborCost) || (stoneCost !== null && (!Number.isFinite(stoneCost) || stoneCost < 0)) || laborCost < 0 || !Number.isFinite(goldCostPerG) || (rules.gold && ((!customerGold && !!form.goldSourceId) ? goldCostPerG <= 0 : goldCostPerG < 0)) || !Number.isFinite(sellingPrice) || sellingPrice <= 0) {
      setCostFormError("Enter valid costs and a selling price greater than zero.");
      setIsSubmitting(false); submittingRef.current = false; return;
    }
    if (form.deadline && form.deadline < todayISO()) {
      setCostFormError("Delivery date must be today or later.");
      setIsSubmitting(false); submittingRef.current = false; return;
    }
    try {
      const applicablePayload = editingId
        ? { invoiceId: form.invoiceId, clientName: titleCase(form.clientName), itemName: titleCase(form.itemName), deadline: form.deadline || undefined, empId: form.empId, ...(rules.gold ? { goldSourceId: form.goldSourceId, goldUsed, goldCostPerG } : {}), ...(rules.scrap ? { goldScrap } : {}), ...(form.serviceType === "Custom" ? { commissionGoldRate: form.commissionGoldRate || null } : {}), ...(rules.stone ? { stoneCost } : {}), sellingPrice }
        : { inquiryId: form.inquiryId, clientName: titleCase(form.clientName), itemName: titleCase(form.itemName), deadline: form.deadline || undefined, contactNum: form.contactNum, empId: form.empId, serviceType: form.serviceType, ...(rules.gold ? { goldSourceId: form.goldSourceId, goldUsed, goldCostPerG } : {}), ...(rules.scrap ? { goldScrap } : {}), ...(form.serviceType === "Custom" ? { commissionGoldRate: form.commissionGoldRate || null } : {}), ...(rules.stone ? { stoneCost } : {}), sellingPrice };
      const payload = stripDisallowedFields(form.serviceType, applicablePayload);
      if (!editingId && !form.inquiryId) throw new Error("Choose an inquiry before creating job costing.");
      const response = await apiFetch(`${BASE_URL}/job-cost${editingId ? `/${encodeURIComponent(editingId)}` : ""}`, { method: editingId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (response.status === 202) { notify(data.message); closeModal(); return; }
      if (!response.ok) { if (["goldUsed", "goldSourceId"].includes(data.field)) { setStockServerError(readableError(data.error)); return; } throw new Error(data.error ?? "Job costing could not be saved."); }
      const saved = normalizeJobCost(data);
      if (editingId) onUpdate(saved); else onAdd(saved);
      closeModal();
    } catch (error) {
      setCostFormError(readableError(error instanceof Error ? error.message : "Job costing could not be saved."));
    } finally {
      setIsSubmitting(false); submittingRef.current = false;
    }
  };

  const finishJob = (job: JobCost) => {
    if (!job.invoiceId) return;
    setFinishTarget(job);
  };
  return (
    <div className="space-y-4">
      <PageHeader title="Jobs" description="Manage job costs and workshop progress." action={<Button variant="primary" asChild><Link to="?view=inquiries"><Plus size={13} />Cost an inquiry</Link></Button>} />
      <JobsTable jobs={jobCosts} onEdit={editJob} onDelete={onDelete} onApprove={onApprove} canApprove={job => isAdmin || !job.invoiceId.startsWith("LV-")} onReady={onReady} onFinish={finishJob} />

      {finishTarget && <FinishSaleModal key={finishTarget.jobCostId} job={finishTarget} inventory={inventory} onClose={() => setFinishTarget(null)} onFinish={materials => onFinish(finishTarget, materials)} />}
      {open && <Modal title={editingId ? "Edit job costing" : "Create job costing"} onClose={closeModal} onSubmit={submit} submitLabel={editingId ? "Save changes" : "Save costing"} isSubmitting={isSubmitting} submitDisabled={!!saveHint} footerNote={saveHint && !isSubmitting ? <span role="status">{saveHint}</span> : undefined} stickyLayout className="job-costing-modal max-w-6xl" formClassName="job-costing-form">
        <div className="job-costing-layout">
          <div className="job-costing-fields">
            {costFormError && <p className="cost-form-error" role="alert">{costFormError}</p>}
            <section className="costing-inquiry-summary" aria-label={editingId ? "Job details" : "Selected inquiry"}>
              <div><p className="section-label">Client</p><p className="font-medium">{form.clientName || "—"}</p></div>
              <div><p className="section-label">Service type</p><p><Badge variant="neutral">{editingId ? form.serviceType : linkedInquiry?.serviceType ?? (linkedInquiry?.category || form.serviceType)}</Badge></p></div>
              <div><p className="section-label">{editingId && !existingJob?.hasInquiryQuote ? "Invoice price" : "Quoted price"}</p><p className="font-medium tabular-nums">{savedQuote == null ? "—" : php(savedQuote)}</p></div>
              {editingId && <div><p className="section-label">Reference</p><p className="font-medium">{formatInvoiceNumber(form.invoiceId)}</p></div>}
            </section>
            <section className="job-costing-group">
              <h2 className="job-costing-group-heading">Workshop details</h2>
              <div className="job-costing-field-grid">
                {!editingId && <FF label="Service type">{changingServiceType
                  ? <SelectField value={form.serviceType} onValueChange={value => { setStockServerError(""); setCostFormError(""); setForm(f => changeCostingService(f, value as ServiceType)); }} aria-label="Service type">{Object.keys(SERVICE_RULES).map(type => <SelectOption value={type} key={type}>{type}</SelectOption>)}</SelectField>
                  : <div className="flex min-h-9 items-center gap-2">
                      <Badge variant="neutral">{form.serviceType}</Badge>
                      <Button variant="link" className="h-auto px-0 py-0 text-xs" onClick={() => setChangingServiceType(true)} disabled={isSubmitting} aria-label="Change service type">Change</Button>
                    </div>}
                </FF>}
                <FF label="Staff" helper={staffError || undefined}>
                  <SelectField value={form.empId} onValueChange={empId => setForm(f => ({ ...f, empId }))} required disabled={staffLoading} aria-label="Staff" placeholder={staffLoading ? "Loading staff…" : "Select staff"}>
                      {historicalStaff && existingJob?.empId && <SelectOption value={existingJob.empId}>{existingJob.staffName || "Name unavailable"} (current assignment)</SelectOption>}
                      {staff.map(person => <SelectOption key={person.empId} value={person.empId}>{person.empName} · {person.empRole}</SelectOption>)}
                    </SelectField>
                </FF>
                <FF label="Item name (optional)"><input className={ic} value={form.itemName} onChange={e => setForm(f => ({ ...f, itemName: e.target.value }))} autoCapitalize="words" onBlur={e => { const value = titleCase(e.currentTarget.value); setForm(f => ({ ...f, itemName: value })); }} placeholder="e.g. Gold ring" maxLength={120} /></FF>
                <FF label="Delivery date (optional)"><DatePicker min={todayISO()} label="Delivery date" value={form.deadline} onChange={deadline => setForm(f => ({ ...f, deadline }))} disabled={isSubmitting} /></FF>
              </div>
            </section>
            {rules.gold && <section className="job-costing-group">
              <h2 className="job-costing-group-heading">Materials</h2>
              <div className="job-costing-field-grid">
                <div className="col-span-2">
                  <FF label={goldSourceRequired ? "Material source" : "Material source (optional)"}>
                    <div className="flex flex-wrap items-center gap-2">
                      <SelectField value={form.goldSourceId || (goldSourceRequired ? "" : "none")} onValueChange={value => updateGold({ goldSourceId: value === "none" ? "" : value, ...(value === "CUSTOMER_GOLD" ? { goldCostPerG: "0" } : {}) })} required={goldSourceRequired} aria-label="Material source" className="min-w-0 flex-1" aria-describedby={selectedGoldSource ? "cost-gold-available" : undefined} placeholder="Select a material source">
                          {!goldSourceRequired && <SelectOption value="none">No material source</SelectOption>}
                          <SelectOption value="CUSTOMER_GOLD">Customer Material</SelectOption>
                          {goldSources.map(source => <SelectOption key={source.referenceId} value={source.referenceId}>{source.itemName}</SelectOption>)}
                        </SelectField>
                      {selectedGoldSource && <Badge id="cost-gold-available" variant="neutral">Available · {milligramsToGrams(selectedGoldSource.availableMg)} g</Badge>}
                    </div>
                  </FF>
                </div>
                <FF label={sourceInUse ? "Material used (g)" : "Material used (g, optional)"}>
                  <input aria-label="Material used in grams" aria-invalid={!!(stockServerError || weightError)} aria-describedby={stockServerError || weightError ? "cost-gold-error" : stockWarning ? "cost-gold-warning" : undefined} type="text" inputMode="decimal" className={ic} value={form.goldUsed} onChange={e => updateGold({ goldUsed: e.target.value })} required={sourceInUse} />
                  {(stockServerError || weightError) && <p id="cost-gold-error" className="field-error" role="alert">{stockServerError || weightError}</p>}
                </FF>
                {rules.scrap && <FF label="Material scrap (g, optional)"><input aria-label="Material scrap in grams" aria-describedby={stockWarning ? "cost-gold-warning" : undefined} type="text" inputMode="decimal" className={ic} value={form.goldScrap} onChange={e => updateGold({ goldScrap: e.target.value })} /></FF>}
                {stockWarning && <p id="cost-gold-warning" className="cost-margin-warning col-span-2 m-0" role="status">{stockWarning}</p>}
                <FF label={requiresMaterialRate ? "Material cost per gram" : "Material cost per gram (optional)"} helper={form.serviceType === "Custom" ? "Used to calculate the cost of material and scrap." : undefined}><CurrencyInput className={ic} value={form.goldCostPerG} onChange={goldCostPerG => updateGold({ goldCostPerG })} required={requiresMaterialRate} /></FF>
                {form.serviceType === "Custom" && <FF label="Gold rate for commission (optional)" helper="Used to calculate commission on remaining gold.">
                  <CurrencyInput className={ic} value={form.commissionGoldRate} onChange={commissionGoldRate => updateGold({ commissionGoldRate })} />
                  {goldRate != null && <Button variant="secondary" size="sm" className="mt-2 text-xs" onClick={() => updateGold({ commissionGoldRate: goldRate.toFixed(2) })}>Use today’s 24K rate</Button>}
                </FF>}
                {rules.stone && <FF label="Stone cost (optional)"><CurrencyInput className={ic} value={form.stoneCost} onChange={stoneCost => setForm(f => ({ ...f, stoneCost }))} /></FF>}
              </div>
            </section>}
            <section className="job-costing-group">
              <h2 className="job-costing-group-heading">Pricing</h2>
              <div className="job-costing-field-grid">
                <FF label="Selling price"><CurrencyInput className={ic} value={form.sellingPrice} onChange={sellingPrice => setForm(f => ({ ...f, sellingPrice }))} required /></FF>
                {rules.labor && <FF label="Labor cost" helper={editingId && !existingJob?.hasInquiryQuote ? "30% of invoice price" : "30% of quoted price"}>
                  <p className="pt-1 text-sm font-medium tabular-nums">{laborCostInput ? php(Number(laborCostInput)) : "—"}</p>
                </FF>}
              </div>
            </section>
          </div>
          <aside className="job-costing-summary" aria-live="polite" aria-label="Live summary">
            <h2>Live summary</h2>
            <dl>
              <div className="cost-summary-price"><dt>Selling price</dt><dd>{validSellingPrice ? php(sellingPrice) : "—"}</dd></div>
              {rules.gold && <div className="cost-summary-detail"><dt>{selectedGoldSource?.category === "SILVER" ? "Silver" : "Gold"}</dt><dd>{form.goldUsed.trim() && !missingRate && !stockError ? php(live.gold) : "—"}</dd></div>}
              {rules.scrap && <div className="cost-summary-detail"><dt>Scrap</dt><dd>{form.goldScrap.trim() && !missingRate && !stockError ? php(live.scrap) : "—"}</dd></div>}
              {rules.stone && <div className="cost-summary-detail"><dt>Stone</dt><dd>{form.stoneCost.trim() ? php(Number(form.stoneCost)) : "—"}</dd></div>}
              {rules.labor && <div className="cost-summary-detail"><dt>Labor</dt><dd>{laborCostInput ? php(Number(laborCostInput)) : "—"}</dd></div>}
              <div className="cost-summary-total"><dt>Total cost</dt><dd>{materialsEntered ? php(live.total) : "—"}</dd></div>
              <div><dt>Profit</dt><dd className={liveMargin === null ? "text-muted-foreground" : live.profit < 0 ? "text-warning" : "text-success"}>{liveMargin === null ? "—" : php(live.profit)}</dd></div>
              <div><dt>Margin</dt><dd>{liveMargin === null ? <span className="text-muted-foreground">—</span> : <Badge variant={marginVariant(liveMargin)}>{pct(liveMargin)}</Badge>}</dd></div>
            </dl>
            {liveMargin !== null && liveMargin < 30 && <p className="cost-margin-warning" role="status">Margin is below 30%. Review your selling price.</p>}
          </aside>
        </div>
      </Modal>}
    </div>
  );
}

// ── multi-category inventory ────────────────────────────────────────────────
const INVENTORY_CATEGORIES = ["GOLD", "SCRAP", "SILVER", "GEMSTONES", "BOXES", "PACKAGING", "FINDINGS", "TOOLS"];
const INVENTORY_UNITS: Record<string, string[]> = { SCRAP: ["grams"], GOLD: ["grams", "troy oz"], SILVER: ["grams"], GEMSTONES: ["carats", "pieces"], BOXES: ["boxes", "pieces"], PACKAGING: ["pieces", "boxes"], FINDINGS: ["pieces", "grams"], TOOLS: ["pieces"] };
const reorderStorageKey = "nilosgold-inventory-reorder-levels";
const defaultReorderLevel = (category: string) => category === "SILVER" ? 100 : category === "GEMSTONES" ? 20 : 10;

function reorderLevel(category: string, saved: unknown) {
  return typeof saved === "number" && Number.isSafeInteger(saved) && saved >= 0 ? saved : defaultReorderLevel(category);
}

function ReorderLevel({ name, unit, level, max, balance, onCommit }: {
  name: string; unit: string; level: number; max: number; balance: number; onCommit: (level: number) => void;
}) {
  const [draft, setDraft] = useState(level);
  const fill = Math.max(0, Math.min(100, balance / max * 100));
  return <div className="inventory-reorder">
    <p>Reorder at <strong>{draft.toLocaleString("en-PH")} {unit}</strong></p>
    <ReorderSlider.Root className="inventory-reorder-slider" value={[draft]} min={0} max={max}
      onValueChange={([value]) => setDraft(value)} onValueCommit={([value]) => onCommit(value)}>
      <ReorderSlider.Track className="inventory-reorder-track">
        <span className="inventory-reorder-fill" style={{ width: fill + "%" }} aria-hidden="true" />
      </ReorderSlider.Track>
      <ReorderSlider.Thumb className="inventory-reorder-thumb" aria-label={"Reorder level for " + name} aria-valuetext={draft + " " + unit} />
    </ReorderSlider.Root>
  </div>;
}

function GoldInventoryView({ inventory, goldRate, onAdd, onUpdate, onDelete, isAdmin, onDetailsSaved }: { isAdmin: boolean; onDetailsSaved: () => void; inventory: InvEntry[]; goldRate: number | null; onAdd: (e: InvEntry) => void; onUpdate: (e: InvEntry) => void; onDelete: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortSpec>({ key: "date", direction: -1 });
  const toggleSort = (key: string) => setSort(s => ({ key, direction: s.key === key ? (s.direction === 1 ? -1 : 1) : 1 }));
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [showLowStock, setShowLowStock] = useState(false);
  const [movementType, setMovementType] = useState<"in" | "out" | "loss">("in");
  const [quantity, setQuantity] = useState("");
  const blank = () => ({ date: todayISO(), referenceId: "", itemName: "", category: "GOLD", goldKarat: "", quantityIn: "", quantityOut: "", quantityLoss: "", unit: "grams", unitPrice: "" });
  const [form, setForm] = useState(blank);
  const products = useMemo(() => groupInventory(inventory), [inventory]);
  const [deleteProductKey, setDeleteProductKey] = useState<string | null>(null);
  const [deleteMovementId, setDeleteMovementId] = useState("");
  const deleteProduct = products.find(product => product.key === deleteProductKey);
  const deleteMovements = deleteProduct?.movements.filter(entry => !isJobInventoryMovement(entry)) ?? [];
  const [detailsProduct, setDetailsProduct] = useState<(typeof products)[number] | null>(null);
  const [itemDescription, setItemDescription] = useState("");
  const [detailsSaving, setDetailsSaving] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const editDetails = (product: (typeof products)[number]) => {
    setDetailsProduct(product); setItemDescription(product.movements[0].itemName); setDetailsError("");
  };
  const saveDetails = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!detailsProduct || detailsSaving) return;
    setDetailsSaving(true); setDetailsError("");
    try {
      const response = await apiFetch(`${BASE_URL}/inventory/${encodeURIComponent(detailsProduct.movements[0].id)}/details`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itemName: titleCase(itemDescription) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Item details could not be saved.");
      setDetailsProduct(null); onDetailsSaved(); notify("Item description updated.");
    } catch (error) { setDetailsError(readableError(error instanceof Error ? error.message : "Item details could not be saved.")); }
    finally { setDetailsSaving(false); }
  };
  const [reorderLevels, setReorderLevels] = useState<Record<string, unknown>>(() => {
    try { return JSON.parse(localStorage.getItem(reorderStorageKey) ?? "{}") ?? {}; }
    catch { return {}; }
  });
  useEffect(() => {
    try { localStorage.setItem(reorderStorageKey, JSON.stringify(reorderLevels)); } catch { }
  }, [reorderLevels]);
  const stockProducts = useMemo(() => products.filter(product =>
    (categoryFilter === "ALL" || product.category === categoryFilter)
    && [product.itemName, product.category, product.goldKarat == null ? "" : `${product.goldKarat}k`].some(value => value.toLowerCase().includes(q.toLowerCase()))
    && (!showLowStock || (product.category !== "SCRAP" && product.balance < reorderLevel(product.category, reorderLevels[product.key]))),
  ), [products, categoryFilter, q, showLowStock, reorderLevels]);
  const stockCards = useMemo(() => sortInventoryStock(stockProducts), [stockProducts]);
  const filtered = useMemo(() => inventory.filter(e => stockProducts.some(product => product.key === inventoryStockKey(e))), [inventory, stockProducts]);
  const visibleProducts = groupInventory(sortRecords(inventory, sort), filtered);
  const totalGold = products.filter(product => product.category === "GOLD").reduce((sum, product) => sum + Math.max(0, product.balance), 0);
  const totalSilver = products.filter(product => product.category === "SILVER").reduce((sum, product) => sum + Math.max(0, product.balance), 0);
  const gemstones = sumGemstonePieces(products);
  const estimate = goldRate === null ? null : estimateGoldValue(products, goldRate);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selectedProduct, setSelectedProduct] = useState("");
  const selectProduct = (key: string) => {
    setSelectedProduct(key);
    setMovementType("in"); setQuantity("");
    const product = products.find(p => p.key === key);
    const latest = product && [...product.movements]
      .sort((a, b) => b.date.localeCompare(a.date) || b.referenceId.localeCompare(a.referenceId))
      .find(row => row.unitPrice !== null && row.unitPrice > 0);
    const unitPrice = latest?.unitPrice != null ? (latest.unitPrice / (latest.unit === "troy oz" && product?.unit === "grams" ? 31.1034768 : 1)).toFixed(2) : "";
    setForm(f => product ? { ...blank(), date: f.date, itemName: product.itemName, category: product.category, goldKarat: product.goldKarat == null ? "" : String(product.goldKarat), unit: product.unit, unitPrice } : blank());
  };
  const addMovement = (key: string) => { setEditingId(null); selectProduct(key); setOpen(true); };
  const units = INVENTORY_UNITS[form.category] ?? ["pieces"];
  const closeModal = () => { setOpen(false); setEditingId(null); setSelectedProduct(""); setMovementType("in"); setQuantity(""); setForm(blank()); };
  const edit = (e: InvEntry) => { const type = e.quantityIn > 0 ? "in" : e.quantityOut > 0 ? "out" : "loss"; setSelectedProduct(""); setEditingId(e.id); setMovementType(type); setQuantity(String(type === "in" ? e.quantityIn : type === "out" ? e.quantityOut : e.quantityLoss)); setForm({ date: e.date, referenceId: e.referenceId, itemName: e.itemName, category: e.category, goldKarat: e.goldKarat == null ? "" : String(e.goldKarat), quantityIn: String(e.quantityIn), quantityOut: String(e.quantityOut), quantityLoss: String(e.quantityLoss), unit: e.unit, unitPrice: e.unitPrice === null ? "" : String(e.unitPrice) }); setOpen(true); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (submittingRef.current) return;
    submittingRef.current = true; setIsSubmitting(true);
    const movedQuantity = Number(quantity) || 0;
    const entry: InvEntry = { id: editingId ?? "", date: form.date, referenceId: form.referenceId, itemName: titleCase(form.itemName), category: form.category, goldKarat: ["GOLD", "SCRAP"].includes(form.category) && form.goldKarat ? Number(form.goldKarat) : null, quantityIn: movementType === "in" ? movedQuantity : 0, quantityOut: movementType === "out" ? movedQuantity : 0, quantityLoss: movementType === "loss" ? movedQuantity : 0, balance: 0, unit: form.unit, unitPrice: form.unitPrice.trim() === "" ? null : Number(form.unitPrice) };
    if (entry.category === "GOLD" && !entry.goldKarat) { alert("Choose a gold karat from 10K to 24K."); setIsSubmitting(false); submittingRef.current = false; return; }
    if (entry.unitPrice !== null && (!Number.isFinite(entry.unitPrice) || entry.unitPrice <= 0)) { alert("Unit price must be greater than zero, or leave it blank when unknown."); setIsSubmitting(false); submittingRef.current = false; return; }
    if (movedQuantity <= 0) { alert("Enter a positive quantity for this stock movement."); setIsSubmitting(false); submittingRef.current = false; return; }
    try {
      const response = await apiFetch(`${BASE_URL}/inventory${editingId ? `/${encodeURIComponent(editingId)}` : ""}`, { method: editingId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: entry.date, itemName: entry.itemName, category: entry.category, goldKarat: entry.goldKarat, quantityIn: entry.quantityIn, quantityOut: entry.quantityOut, quantityLoss: entry.quantityLoss, unit: entry.unit, unitPrice: entry.unitPrice }) });
      const saved = await response.json();
      if (response.status === 202) { alert(saved.message); closeModal(); setIsSubmitting(false); submittingRef.current = false; return; }
      if (!response.ok) throw new Error(saved.error ?? "Inventory entry could not be saved.");
      const result = normalizeInventory(saved); if (editingId) onUpdate(result); else onAdd(result);
    } catch (error) { alert(error instanceof Error ? error.message : "Inventory entry could not be saved."); setIsSubmitting(false); submittingRef.current = false; return; }
    closeModal(); setIsSubmitting(false); submittingRef.current = false;
  };
  return <div className="space-y-4">
    <PageHeader title="Inventory" description="Track stock, materials, and movement across your workshop." action={<AddStockChangeButton onClick={() => { setForm(blank()); setSelectedProduct(""); setEditingId(null); setMovementType("in"); setQuantity(""); setOpen(true); }} />} />
    <div className="inventory-stats-grid">{[["Total gold on hand", `${totalGold.toLocaleString("en-PH", { maximumFractionDigits: 3 })} g`], ["Estimated value", estimate === null ? "Rate unavailable" : php(estimate)], ["Silver", `${totalSilver.toLocaleString("en-PH", { maximumFractionDigits: 3 })} g`], ["Gemstones", `${gemstones.toLocaleString("en-PH", { maximumFractionDigits: 3 })} pcs`]].map(([label, value]) => <section key={label} className="inventory-stat"><p className="section-label">{label}</p><p className="inventory-stat-value">{value}</p></section>)}</div>
    <div className="inventory-filter-row"><SearchBar value={q} onChange={setQ} placeholder="Search material or item…" /><SelectField className="inventory-category-select" value={categoryFilter} onValueChange={setCategoryFilter} aria-label="Filter inventory category"><SelectOption value="ALL">All categories</SelectOption>{INVENTORY_CATEGORIES.map(c => <SelectOption key={c} value={c}>{c[0] + c.slice(1).toLowerCase()}</SelectOption>)}</SelectField><label className="inline-flex items-center gap-2 text-sm text-muted-foreground whitespace-nowrap"><input type="checkbox" checked={showLowStock} onChange={e => setShowLowStock(e.target.checked)} /> Show low stock only</label><span className="text-xs text-muted-foreground whitespace-nowrap">{filtered.length.toLocaleString()} movement records</span></div>
    {detailsProduct && <Modal title="Edit item details" onClose={() => setDetailsProduct(null)} onSubmit={saveDetails} submitLabel="Save item details" isSubmitting={detailsSaving}>
      <FF label="Item description"><input className={ic} value={itemDescription} onChange={event => setItemDescription(event.target.value)} autoCapitalize="words" onBlur={event => setItemDescription(titleCase(event.currentTarget.value))} maxLength={120} required /></FF>
      <p className="text-sm text-muted-foreground">{detailsProduct.category} · {detailsProduct.unit}. This updates the description across this item's records. Stock quantities, prices, and movement dates stay the same.</p>
      {detailsError && <p role="alert" className="text-sm text-danger">{detailsError}</p>}
    </Modal>}
    <section aria-labelledby="stock-levels-heading">
      <h2 id="stock-levels-heading" className="mb-3 text-base font-semibold">Stock levels</h2>
      <div className="inventory-stock-grid">{stockCards.map(product => {
        const level = reorderLevel(product.category, reorderLevels[product.key]);
        const low = product.category !== "SCRAP" && product.balance < level;
        const unit = product.unit === "grams" ? "g" : product.unit;
        const max = Math.max(defaultReorderLevel(product.category) * 3, level, Math.ceil(product.balance * 1.25));
        const deletableMovements = product.movements.filter(entry => !isJobInventoryMovement(entry));
        return <article key={product.key} className="inventory-stock-card">
          <div className="inventory-stock-header">
            <h3 className="inventory-stock-heading">{titleCase(product.itemName)}</h3>
            <div className="inventory-stock-actions flex shrink-0 gap-1">{isAdmin && <Button variant="ghost" size="icon" aria-label={`Edit item ${product.itemName}`} title="Edit item details" onClick={() => editDetails(product)}><PenSquare size={16} /></Button>}<Button variant="secondary" size="icon" className="inventory-add-stock" aria-label={`Add stock for ${product.itemName}`} title="Add stock" onClick={() => addMovement(product.key)}><Plus size={16} aria-hidden="true" /></Button>
              {deletableMovements.length > 0 && <Button variant="ghost" size="sm" type="button" className="inventory-stock-delete" aria-label={`Delete stock movement for ${product.itemName}`} onClick={() => {
                if (product.movements.length === 1) onDelete(deletableMovements[0].id);
                else { setDeleteMovementId(""); setDeleteProductKey(product.key); }
              }}>Delete</Button>}
            </div>
          </div>
          <p className="inventory-stock-value">{product.balance.toLocaleString("en-PH", { maximumFractionDigits: 3 })} <span>{unit}</span>{low && <span className="inventory-low-stock">Low stock</span>}</p>
          {product.category !== "SCRAP" && <ReorderLevel name={product.itemName} unit={unit} level={level} max={max} balance={product.balance}
            onCommit={value => setReorderLevels(previous => ({ ...previous, [product.key]: value }))} />}
        </article>;
      })}{!stockCards.length && <p className="text-sm text-muted-foreground">No metal or gemstone stock matches these filters.</p>}</div>
    </section>
    <section className="inventory-ledger" aria-labelledby="ledger-heading"><div className="mb-3"><h2 id="ledger-heading" className="text-base font-semibold">Inventory movement ledger</h2><p className="mt-1 text-xs text-muted-foreground">Movement records grouped by material.</p></div><TableWrap><thead><tr>{[["Date", "date"], ["Reference", "referenceId"], ["Item", "itemName"], ["In (units)", "quantityIn"], ["Out (units)", "quantityOut"], ["Loss (units)", "quantityLoss"], ["Balance (units)", "balance"]].map(([h, k]) => <SortableHeader key={h} label={h} sortKey={k} sort={sort} onSort={toggleSort} />)}<th className={thc}>Actions</th></tr></thead>
      <tbody>{visibleProducts.map(product => <Fragment key={product.key}>
        <tr className="border-b border-border bg-muted/30">
          <td className={tdc} colSpan={3}><Button variant="ghost" type="button" className="flex items-center gap-2 text-left" aria-expanded={expanded.has(product.key)} onClick={() => setExpanded(previous => { const next = new Set(previous); if (next.has(product.key)) next.delete(product.key); else next.add(product.key); return next; })}>
            {expanded.has(product.key) ? <ChevronUp size={15} /> : <ChevronDown size={15} />}<span>{titleCase(product.itemName)}</span>
          </Button></td>
          <td /><td /><td />
          <td className={tdr + " text-primary-text font-semibold"}>{product.balance.toLocaleString("en-PH", { maximumFractionDigits: 3 })}</td>
          <td className={tdc}><div className="inventory-item-actions flex items-center gap-2">{isAdmin && <Button variant="ghost" size="icon" aria-label={`Edit item ${product.itemName}`} title="Edit item details" onClick={() => editDetails(product)}><PenSquare size={16} /></Button>}<Button variant="ghost" size="icon" aria-label={`Add stock for ${product.itemName}`} title="Add stock change" onClick={() => addMovement(product.key)}><Plus size={16} /></Button></div></td>
        </tr>
        {expanded.has(product.key) && <tr className="inventory-child-header"><th colSpan={3}>Movement</th><th>In ({product.unit === "grams" ? "g" : product.unit})</th><th>Out ({product.unit === "grams" ? "g" : product.unit})</th><th>Loss ({product.unit === "grams" ? "g" : product.unit})</th><th>Balance ({product.unit === "grams" ? "g" : product.unit})</th><th>Actions</th></tr>}
        {expanded.has(product.key) && product.movements.map(e => <TRow key={e.id} onClick={isJobInventoryMovement(e) ? undefined : () => edit(e)}><td className={tdc} colSpan={3}>{fmtDate(e.date)} · <span className="text-primary-text/80">{e.category === "SCRAP" && e.jobCostId ? e.jobCostId : e.referenceId}</span>{e.category === "SCRAP" && <Badge variant="neutral" className="ml-2">{e.goldKarat == null ? "Source karat unknown" : `${e.goldKarat}K source`}</Badge>}</td><td className={tdr}>{e.quantityIn ? `+${e.quantityIn}` : "—"}</td><td className={tdr}>{e.quantityOut ? `-${e.quantityOut}` : "—"}</td><td className={tdr}>{e.quantityLoss || "—"}</td><td className={tdr + " text-primary-text font-semibold"}>{e.balance}</td><td className={tdc}>{isJobInventoryMovement(e) ? <span className="text-xs text-muted-foreground" title="Edit the linked job costing to adjust this movement">From job costing</span> : <div className="table-row-actions"><Button variant="ghost" size="icon" aria-label="Edit inventory entry" type="button" onClick={event => { event.stopPropagation(); edit(e); }} title="Edit"><PenSquare size={16} /></Button><Button variant="ghost" size="icon" className="row-action-delete" aria-label="Delete stock movement" type="button" onClick={event => { event.stopPropagation(); onDelete(e.id); }} title="Delete"><Trash2 size={16} /></Button></div>}</td></TRow>)}
      </Fragment>)}{!visibleProducts.length && <EmptyRow cols={10} />}</tbody>
    </TableWrap></section>
    {deleteProduct && <Modal title={`Delete a movement for ${titleCase(deleteProduct.itemName)}`} onClose={() => setDeleteProductKey(null)} submitLabel="Continue" submitDisabled={!deleteMovementId} onSubmit={event => {
      event.preventDefault();
      if (!deleteMovements.some(entry => entry.id === deleteMovementId)) return;
      setDeleteProductKey(null);
      onDelete(deleteMovementId);
    }}>
      <FF label="Stock movement">
        <SelectField aria-label="Stock movement" value={deleteMovementId} onValueChange={setDeleteMovementId} required placeholder="Select a movement">
          {deleteMovements.map(entry => <SelectOption key={entry.id} value={entry.id}>{fmtDate(entry.date)} · {entry.referenceId}</SelectOption>)}
        </SelectField>
      </FF>
    </Modal>}
    {
      open && <Modal title={editingId ? "Edit inventory entry" : "Add stock change"} submitDisabled={form.category === "GOLD" && !form.goldKarat} onClose={closeModal} onSubmit={submit} submitLabel={editingId ? "Update entry" : "Save entry"} isSubmitting={isSubmitting}>
        {!editingId && <FF label="Product"><SelectField className="mb-4" aria-label="Inventory product" value={selectedProduct} onValueChange={value => selectProduct(value)}><SelectOption value="">Create a new product</SelectOption>{products.map(product => <SelectOption key={product.key} value={product.key}>{product.itemName} · {product.category} · {product.unit}</SelectOption>)}</SelectField></FF>}
        <div className="grid grid-cols-2 gap-4"><FF label="Date"><input type="date" max={todayISO()} className={ic} value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} required /></FF><FF label="Reference"><input className={`${ic} read-only-field`} value={form.referenceId} readOnly placeholder="Assigned when saved" /></FF>
          <FF label="Category"><SelectField aria-label="Category" disabled={!!selectedProduct} value={form.category} onValueChange={value => { const category = value; setForm(f => ({ ...f, category, goldKarat: ["GOLD", "SCRAP"].includes(category) ? f.goldKarat : "", unit: INVENTORY_UNITS[category][0] })); }}>{INVENTORY_CATEGORIES.map(c => <SelectOption key={c} value={c}>{c[0] + c.slice(1).toLowerCase()}</SelectOption>)}</SelectField></FF>{["GOLD", "SCRAP"].includes(form.category) && <FF label="Karat"><SelectField aria-label="Karat" disabled={!!selectedProduct} value={form.goldKarat} onValueChange={value => setForm(f => ({ ...f, goldKarat: value }))} required={form.category === "GOLD"} placeholder={form.category === "GOLD" ? "Select karat" : undefined}>{form.category !== "GOLD" && <SelectOption value="">Select karat</SelectOption>}{Array.from({ length: 15 }, (_, i) => i + 10).map(karat => <SelectOption key={karat} value={karat}>{karat}K</SelectOption>)}</SelectField></FF>}<FF label="Unit"><SelectField aria-label="Unit" disabled={!!selectedProduct} value={form.unit} onValueChange={value => setForm(f => ({ ...f, unit: value }))}>{units.map(u => <SelectOption key={u} value={u}>{u}</SelectOption>)}</SelectField></FF>
          <div className="col-span-2"><FF label="Item Description"><input className={ic} value={form.itemName} onChange={e => setForm(f => ({ ...f, itemName: e.target.value }))} autoCapitalize="words" onBlur={e => { const value = titleCase(e.currentTarget.value); setForm(f => ({ ...f, itemName: value })); }} placeholder="e.g. 18k chain, gemstone, ring box" required /></FF></div>
          <div className="col-span-2 inventory-movement-toggle" role="group" aria-label="Stock movement type">{([{ value: "in", label: "Stock in" }, { value: "out", label: "Stock out" }, { value: "loss", label: "Loss/scrap" }] as const).map(option => <Button key={option.value} type="button" variant={movementType === option.value ? "secondary" : "ghost"} aria-pressed={movementType === option.value} onClick={() => setMovementType(option.value)}>{option.label}</Button>)}</div>
          <FF label={`Quantity (${form.unit})`}><input type="number" min="0.01" step="0.01" className={ic} value={quantity} onChange={e => setQuantity(e.target.value)} required /></FF>{movementType === "in" && <FF label={`Unit Price (₱ / ${form.unit})`}><input type="number" min="0.01" step="0.01" className={ic} value={form.unitPrice} onChange={e => setForm(f => ({ ...f, unitPrice: e.target.value }))} placeholder="Unknown" /><p className="mt-1 text-xs text-muted-foreground">Leave blank if unknown. Unpriced stock is excluded from purchase expenses until a price is entered.</p></FF>}
        </div><p className="text-xs text-muted-foreground">Stock balance is calculated for each category, item, and unit.</p>
      </Modal>}
  </div>;
}

// ── inquiries ───────────────────────────────────────────────────────────────
type InquiryClient = { clientId: string; clientName: string; contactNum: string | null; email: string | null; createdAt: string };

function InquiriesView({ inquiries, onAdd, onUpdate, onDelete, onStartCosting }: { inquiries: Inquiry[]; onAdd: (i: Inquiry) => void; onUpdate: (i: Inquiry) => void; onDelete: (id: string) => void; onStartCosting: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortSpec>({ key: "quoteAge", direction: 1 });
  const [activeStatus, setActiveStatus] = useViewParam<string>("inquiryStatus", "All", value => ["All", "Pending", "Quoted", "Converted to job", "Closed"].includes(value));
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [selectedInquiry, setSelectedInquiry] = useState<Inquiry | null>(null);
  const toggleSort = (key: string) => setSort(s => ({ key, direction: s.key === key ? (s.direction === 1 ? -1 : 1) : 1 }));
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [form, setForm] = useState({ customerName: "", contactInfo: "", email: "", details: "", category: "", quotedPrice: "", isFullyPaid: false, status: "Pending" as InqStatus });
  const [clients, setClients] = useState<InquiryClient[] | null>(null);
  const [clientLookupFailed, setClientLookupFailed] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string>();
  const [showClientOptions, setShowClientOptions] = useState(false);
  const [activeClientIndex, setActiveClientIndex] = useState(-1);
  const clientOptionsId = useId();
  const isNewInquiryOpen = open && !editingId;

  useEffect(() => {
    if (!isNewInquiryOpen) return;
    const controller = new AbortController();
    setClients(null);
    setClientLookupFailed(false);
    async function loadClients() {
      try {
        const response = await apiFetch(`${BASE_URL}/client`, { signal: controller.signal });
        if (!response.ok) throw new Error("Client lookup failed");
        const records: InquiryClient[] = await response.json();
        if (!controller.signal.aborted) {
          setClients(records.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        }
      } catch {
        if (!controller.signal.aborted) setClientLookupFailed(true);
      }
    }
    void loadClients();
    return () => controller.abort();
  }, [isNewInquiryOpen]);

  const clientSearch = form.customerName.trim().toLowerCase();
  const clientOptions = useMemo(() => (clients ?? [])
    .filter(client => client.clientName.toLowerCase().includes(clientSearch))
    .slice(0, 5), [clients, clientSearch]);
  const clientOptionsOpen = isNewInquiryOpen && showClientOptions && !selectedClientId;
  const activeClient = clientOptionsOpen ? clientOptions[activeClientIndex] : undefined;

  const selectClient = (client: InquiryClient) => {
    setSelectedClientId(client.clientId);
    setForm(current => ({
      ...current,
      customerName: client.clientName,
      contactInfo: normalizeContactInput(client.contactNum ?? ""),
      email: client.email ?? "",
    }));
    setShowClientOptions(false);
    setActiveClientIndex(-1);
  };

  const inquiryStatus = (inquiry: Inquiry) => inquiryBucket(inquiry.status, inquiry.quotedPrice);
  const statusForTab = (inquiry: Inquiry, tab: string) => inquiryMatchesTab(inquiry.status, inquiry.quotedPrice, tab);
  const [page, setPage] = useViewParam<number>("inquiryPage", 1);
  const tabs = ["All", "Pending", "Quoted", "Converted to job", "Closed"];
  const counts = Object.fromEntries(tabs.map(tab => [tab, inquiries.filter(inquiry => statusForTab(inquiry, tab)).length]));
  const filtered = sortRecords(useMemo(() => inquiries.filter(i =>
    statusForTab(i, activeStatus) && (paymentFilter === "all" || i.isFullyPaid === (paymentFilter === "paid")) && [i.customerName, i.category, i.contactInfo, i.details, i.email, i.inquiryId].some(v => v.toLowerCase().includes(q.trim().toLowerCase()))
  ), [inquiries, q, activeStatus, paymentFilter]), sort).sort((a, b) => b.date.localeCompare(a.date) * (sort.key === "quoteAge" ? sort.direction : 1));

  const resetForm = () => setForm({ customerName: "", contactInfo: "", email: "", details: "", category: "", quotedPrice: "", isFullyPaid: false, status: "Pending" });
  const closeModal = () => {
    setOpen(false);
    setEditingId(null);
    setSelectedClientId(undefined);
    setShowClientOptions(false);
    setActiveClientIndex(-1);
    resetForm();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    const entry: Inquiry = {
      inquiryId: editingId ?? "",
      date: editingId ? (inquiries.find(i => i.inquiryId === editingId)?.date ?? todayISO()) : todayISO(), customerName: selectedClientId ? form.customerName : titleCase(form.customerName),
      contactInfo: form.contactInfo, email: form.email, details: form.details, category: form.category,
      quotedPrice: parseFloat(form.quotedPrice) || 0, isFullyPaid: form.isFullyPaid, status: form.status
    };
    try {
      if (form.contactInfo && !isValidPHContact(form.contactInfo)) throw new Error("Enter a valid Philippine contact number (11 digits starting with 09).");
      if (form.email && !isValidEmail(form.email)) throw new Error("Enter a valid email address.");
      const response = await apiFetch(`${BASE_URL}/inquiries${editingId ? `/${encodeURIComponent(editingId)}` : ""}`, {
        method: editingId ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: entry.date, customerName: entry.customerName,
          contactInfo: entry.contactInfo, email: entry.email, details: entry.details, category: entry.category,
          quotedPrice: entry.quotedPrice, isFullyPaid: entry.isFullyPaid, clientId: editingId ? undefined : selectedClientId
        })
      });
      const data = await response.json();
      if (response.status === 202) { alert(data.message); closeModal(); setIsSubmitting(false); submittingRef.current = false; return; }
      if (!response.ok) throw new Error(data.error ?? "Inquiry could not be saved");
      Object.assign(entry, normalizeInquiry(data));
    } catch (error) { alert(error instanceof Error ? error.message : "Inquiry could not be saved"); setIsSubmitting(false); submittingRef.current = false; return; }
    if (editingId) {
      onUpdate(entry);
    } else {
      onAdd(entry);
    }
    closeModal();
    setIsSubmitting(false);
    submittingRef.current = false;
  };

  const currentPage = resultPage(page, filtered.length);
  const visibleInquiries = filtered.slice((currentPage - 1) * reviewPageSize, currentPage * reviewPageSize);
  const dayCounts = new Map<string, number>();
  for (const inquiry of filtered) dayCounts.set(inquiry.date, (dayCounts.get(inquiry.date) ?? 0) + 1);
  const groups = new Map<string, Inquiry[]>();
  for (const inquiry of visibleInquiries) {
    const day = groups.get(inquiry.date);
    if (day) day.push(inquiry);
    else groups.set(inquiry.date, [inquiry]);
  }
  const showStatus = activeStatus === "All";
  const today = recordDay(new Date().toISOString());
  return <div className="space-y-4">
    <PageHeader title="Inquiries" description="Manage customer requests and prepare new jobs." action={<AddBtn onClick={() => { resetForm(); setEditingId(null); setOpen(true); }} label="Add inquiry" />} />
    <Tabs.Root value={activeStatus} onValueChange={value => { setActiveStatus(value); setPage(1); }} className="space-y-4">
    <div className="record-panel">
    <div className="record-toolbar">
      <Tabs.List aria-label="Inquiry status" className="record-tabs">
        {tabs.map(tab => <Tabs.Trigger key={tab} value={tab}>
          {tab}<span className="tabular-nums">{counts[tab]}</span>
        </Tabs.Trigger>)}
      </Tabs.List>
      <div className="record-search">
        <SearchBar value={q} onChange={value => { setQ(value); setPage(1); }} placeholder="Search..." className="w-full min-w-0" />
      </div>
      <div className="record-controls">
        <RecordMenu label="Filter" kind="filter">
          <RecordOptions label="Payment" value={paymentFilter} options={[["all", "All payments"], ["paid", "Fully paid"], ["unpaid", "Unpaid"]]}
            onChange={value => { setPaymentFilter(value); setPage(1); }} />
        </RecordMenu>
        <RecordMenu label="Sort" kind="sort">
          <RecordOptions label="Alphabetically within each day" value={sort.key === "customerName" ? String(sort.direction) : ""}
            options={[["1", "A to Z"], ["-1", "Z to A"]]} onChange={value => setSort({ key: "customerName", direction: value === "1" ? 1 : -1 })} />
          <RecordOptions label="By date" value={sort.key === "quoteAge" ? String(sort.direction) : "1"}
            options={[["1", "Newest to oldest"], ["-1", "Oldest to newest"]]} onChange={value => setSort({ key: "quoteAge", direction: value === "1" ? 1 : -1 })} />
        </RecordMenu>
      </div>
    </div>
    <Tabs.Content value={activeStatus} className="space-y-4">
    {inquiries.length === 0 ? <div className="flex min-h-72 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground"><MessageSquare size={22} /></div>
      <h2 className="text-xl font-semibold">No inquiries yet</h2>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">Customer requests will appear here so you can review and prepare jobs.</p>
      <Button variant="primary" className="mt-5" onClick={() => { resetForm(); setEditingId(null); setOpen(true); }}>Add Inquiry</Button>
    </div> : !filtered.length ? <div className="rounded-xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">No inquiries match these filters.</div> : <div className="record-table overflow-x-auto" role="region" aria-label="Inquiries table" tabIndex={0}>
      <table className="inquiry-table w-full min-w-[760px] text-xs font-sans">
        <thead><tr>
          <SortableHeader label="Client" sortKey="customerName" sort={sort} onSort={toggleSort} />
          <SortableHeader label="Service type" sortKey="category" sort={sort} onSort={toggleSort} />
          <th scope="col" className={thc}>Contact</th>
          <SortableHeader label="Quote age" sortKey="quoteAge" sort={sort} onSort={toggleSort} />
          <SortableHeader label="Quoted price" sortKey="quotedPrice" sort={sort} onSort={toggleSort} align="right" />
          <SortableHeader label="Payment" sortKey="isFullyPaid" sort={sort} onSort={toggleSort} />
          {showStatus && <SortableHeader label="Status" sortKey="status" sort={sort} onSort={toggleSort} />}
          <th scope="col" className={thc + " w-48 text-right"}>Actions</th>
        </tr></thead>
        {Array.from(groups, ([day, items]) => {
          const count = dayCounts.get(day)!;
          const age = inquiryAgeDays(day, today);
          return <tbody key={day}>
            <tr className="inquiry-day"><th colSpan={showStatus ? 8 : 7} scope="rowgroup">
              {recordDayLabel(day)} <span>· {count} {count === 1 ? "inquiry" : "inquiries"}</span>
            </th></tr>
            {items.map(i => <TRow key={i.inquiryId} instant onClick={() => setSelectedInquiry(i)}>
              <td className={tdc + " font-medium"}><button type="button" className="inquiry-client block truncate rounded-sm text-left focus-visible:outline-2 focus-visible:outline-ring" title={i.customerName} onClick={() => setSelectedInquiry(i)}>{i.customerName || i.inquiryId}</button></td>
              <td className={tdc}><Badge variant="neutral">{i.serviceType ?? (i.category || "—")}</Badge></td>
              <td className={tdc}>{i.contactInfo ? <a href={"tel:" + i.contactInfo} aria-label={`Call ${i.customerName || i.inquiryId} at ${i.contactInfo}`} className="inquiry-call inline-flex items-center gap-1.5 rounded-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"><Phone size={13} strokeWidth={1.75} aria-hidden="true" />{formatContact(i.contactInfo)}</a> : "—"}</td>
              <td className={tdc + " tabular-nums"}>{inquiryStatus(i) === "Quoted" && age !== null ? `${age} ${age === 1 ? "day" : "days"}` : "—"}</td>
              <td className={tdr}>{php(i.quotedPrice)}</td>
              <td className={tdc}><InquiryPaymentPill paid={i.isFullyPaid} /></td>
              {showStatus && <td className={tdc}><StatusPill status={inquiryStatus(i)} ledger /></td>}
              <td className={tdc + " text-right"}>{i.status === "Pending" && <div className="flex items-center justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => onStartCosting(i.inquiryId)} className="inquiry-convert text-xs">Convert to job</Button>
                <div className="table-row-actions">
                  <Button variant="ghost" size="icon" aria-label="Edit inquiry" onClick={() => { setEditingId(i.inquiryId); setForm({ customerName: i.customerName, contactInfo: i.contactInfo, email: i.email, details: i.details, category: i.category, quotedPrice: String(i.quotedPrice), isFullyPaid: i.isFullyPaid, status: i.status }); setOpen(true); }} title="Edit"><PenSquare size={16} /></Button>
                  <Button variant="ghost" size="icon" className="row-action-delete" aria-label="Delete inquiry" onClick={() => onDelete(i.inquiryId)} title="Delete"><Trash2 size={16} /></Button>
                </div>
              </div>}</td>
            </TRow>)}
          </tbody>;
        })}
      </table>
    </div>}
    <div className="mt-4"><ResultsPagination page={currentPage} total={filtered.length} label="inquiries" onChange={setPage} /></div>
    </Tabs.Content>
    </div>
    </Tabs.Root>
    <Sheet open={!!selectedInquiry} onOpenChange={open => { if (!open) setSelectedInquiry(null); }}>
      <SheetContent className="record-drawer w-full sm:max-w-lg">
        {selectedInquiry && <>
          <SheetHeader className="record-drawer-header">
            <SheetTitle className="text-xl">{selectedInquiry.customerName || selectedInquiry.inquiryId}</SheetTitle>
            <SheetDescription>{selectedInquiry.serviceType ?? selectedInquiry.category} · {recordDayLabel(selectedInquiry.date)}</SheetDescription>
            <div className="record-drawer-status">
              <StatusPill status={inquiryStatus(selectedInquiry)} ledger />
              <InquiryPaymentPill paid={selectedInquiry.isFullyPaid} />
            </div>
          </SheetHeader>
          <div className="record-drawer-body">
            <section className="record-drawer-summary">
              <h3>Quoted price</h3>
              <p className="record-drawer-amount">{php(selectedInquiry.quotedPrice)}</p>
            </section>
            <section>
              <h3>Client information</h3>
              <dl className="record-drawer-fields">
                <div><dt>Contact</dt><dd>{selectedInquiry.contactInfo || "—"}</dd></div>
                <div><dt>Email</dt><dd>{selectedInquiry.email || "—"}</dd></div>
              </dl>
            </section>
            <section>
              <h3>Details</h3>
              <p className="record-drawer-note whitespace-pre-wrap">{selectedInquiry.details || "No details provided."}</p>
            </section>
          </div>
          {selectedInquiry.status === "Pending" && <SheetFooter className="record-drawer-footer">
            <Button variant="ghost" className="record-action record-action-active" onClick={() => { const id = selectedInquiry.inquiryId; setSelectedInquiry(null); onStartCosting(id); }}>Convert to job</Button>
          </SheetFooter>}
        </>}
      </SheetContent>
    </Sheet>
    {open && (
      <Modal title={editingId ? "Edit inquiry" : "Add new inquiry"} submitDisabled={!form.category} onClose={closeModal} onSubmit={submit} submitLabel={editingId ? "Update entry" : "Save entry"} isSubmitting={isSubmitting}>
        <div className="grid grid-cols-2 gap-4">
          <FF label="Client name">
            <div className="relative">
              <input
                className={ic}
                value={form.customerName}
                autoCapitalize="words"
                autoComplete="off"
                placeholder="Full name"
                required
                role={editingId ? undefined : "combobox"}
                aria-autocomplete={editingId ? undefined : "list"}
                aria-expanded={editingId ? undefined : clientOptionsOpen}
                aria-controls={clientOptionsOpen ? clientOptionsId : undefined}
                aria-activedescendant={activeClient ? `${clientOptionsId}-${activeClientIndex}` : undefined}
                onFocus={() => setShowClientOptions(true)}
                onChange={event => {
                  const customerName = event.currentTarget.value;
                  setForm(current => ({ ...current, customerName }));
                  setSelectedClientId(undefined);
                  setShowClientOptions(true);
                  setActiveClientIndex(-1);
                }}
                onBlur={event => {
                  const customerName = titleCase(event.currentTarget.value);
                  if (!selectedClientId) setForm(current => ({ ...current, customerName }));
                  setShowClientOptions(false);
                  setActiveClientIndex(-1);
                }}
                onKeyDown={event => {
                  if (editingId || event.nativeEvent.isComposing) return;
                  if (event.key === "Escape" && clientOptionsOpen) {
                    event.preventDefault();
                    setShowClientOptions(false);
                    setActiveClientIndex(-1);
                  }
                  if (event.key === "Enter" && activeClient) {
                    event.preventDefault();
                    selectClient(activeClient);
                  }
                  if (!selectedClientId && clientOptions.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                    event.preventDefault();
                    setShowClientOptions(true);
                    setActiveClientIndex(index => event.key === "ArrowDown"
                      ? Math.min(index + 1, clientOptions.length - 1)
                      : index < 0 ? clientOptions.length - 1 : Math.max(index - 1, 0));
                  }
                }}
              />
              {clientOptionsOpen && <div className="absolute top-full z-10 mt-1 w-full min-w-48 rounded-lg border border-foreground/15 bg-popover p-1 text-popover-foreground shadow-md">
                <ul id={clientOptionsId} role="listbox" aria-label={clientSearch ? "Matching clients" : "Recent clients"}>
                  {clientOptions.map((client, index) => <li
                    key={client.clientId}
                    id={`${clientOptionsId}-${index}`}
                    role="option"
                    aria-selected={index === activeClientIndex}
                    className="cursor-pointer rounded-[calc(var(--radius-lg)-0.25rem)] px-2 py-1.5 text-sm aria-selected:bg-accent hover:bg-accent"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => selectClient(client)}
                  >
                    <span className="block break-words font-medium">{client.clientName}</span>
                    {(client.contactNum || client.email) && <span className="block break-words text-xs text-muted-foreground">{client.contactNum || client.email}</span>}
                  </li>)}
                </ul>
                {!clientOptions.length && <p role="status" className="px-2 py-1.5 text-xs text-muted-foreground">
                  {clientLookupFailed ? "Client suggestions unavailable" : clients ? "No matching clients" : "Loading clients…"}
                </p>}
              </div>}
            </div>
          </FF>
          <FF label="Contact Info"><ContactInput className={ic} value={form.contactInfo} onChange={contactInfo => setForm(f => ({ ...f, contactInfo }))} /></FF>
          <FF label="Email for receipt / pickup"><input type="email" className={ic} value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="customer@example.com" /></FF>
          <FF label="Service type">
            <SelectField value={form.category} onValueChange={category => setForm(f => ({ ...f, category }))} required aria-label="Service type" placeholder="Select a service type">
                {form.category && !Object.hasOwn(SERVICE_RULES, form.category) && <SelectOption value={form.category}>{form.category} (existing)</SelectOption>}
                {Object.keys(SERVICE_RULES).map(type => <SelectOption key={type} value={type}>{type}</SelectOption>)}
              </SelectField>
          </FF>
          <FF label="Quoted Price (₱)"><input type="number" min="0" step="0.01" className={ic} value={form.quotedPrice} onChange={e => setForm(f => ({ ...f, quotedPrice: e.target.value }))} placeholder="0.00" required /></FF>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={form.isFullyPaid} onChange={e => setForm(f => ({ ...f, isFullyPaid: e.target.checked }))} /> Fully Paid</label><div className="col-span-2"><FF label="Details / Notes"><textarea className={ic + " h-20 resize-none"} value={form.details} onChange={e => setForm(f => ({ ...f, details: e.target.value }))} placeholder="Describe the customer's request…" /></FF></div>
          <p className="self-end text-xs text-muted-foreground">Status changes automatically as the inquiry moves through costing and sales.</p>
        </div >
      </Modal >
    )}
  </div>;
}

// ── expenses ────────────────────────────────────────────────────────────────
function ExpensesView({ expenses, onAdd, onUpdate, onDelete, payroll = false }: { payroll?: boolean; expenses: Expense[]; onAdd: (e: Expense) => void; onUpdate: (e: Expense) => void; onDelete: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [form, setForm] = useState({ expDate: "", category: "", description: "", amount: "" });
  const resetForm = () => setForm({ expDate: todayISO(), category: payroll ? "Payroll" : "", description: "", amount: "" });
  const closeModal = () => { setOpen(false); setEditingId(null); resetForm(); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    const entry: Expense = {
      expenseId: editingId ?? "", expDate: form.expDate,
      category: form.category, description: titleCase(form.description), amount: parseFloat(form.amount) || 0
    };
    try {
      const response = await apiFetch(`${BASE_URL}/expenses${editingId ? `/${encodeURIComponent(editingId)}` : ""}`, {
        method: editingId ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expenseId: entry.expenseId, category: entry.category,
          amount: entry.amount, description: entry.description, expDate: entry.expDate
        })
      });
      const saved = await response.json();
      if (response.status === 202) { alert(saved.message); closeModal(); setIsSubmitting(false); submittingRef.current = false; return; }
      if (!response.ok) throw new Error(saved.error ?? "Expense could not be saved");
      entry.expenseId = saved.expenseId; entry.expDate = apiDate(saved.expDate ?? saved.date);
    } catch (error) { alert(error instanceof Error ? error.message : "Expense could not be saved"); setIsSubmitting(false); submittingRef.current = false; return; }
    if (editingId) {
      onUpdate(entry);
    } else {
      onAdd(entry);
    }
    closeModal();
    setIsSubmitting(false);
    submittingRef.current = false;
  };

  return (
    <div className="space-y-4">
      <ExpensesLedger payroll={payroll} expenses={expenses} onAdd={() => { resetForm(); setEditingId(null); setOpen(true); }} onEdit={entry => { setEditingId(entry.expenseId); setForm({ expDate: entry.expDate, category: entry.category, description: entry.description, amount: String(entry.amount) }); setOpen(true); }} onDelete={onDelete} />
      {open && (
        <Modal title={payroll ? (editingId ? "Edit payroll payment" : "Record payroll payment") : (editingId ? "Edit expense entry" : "Add expense entry")} submitDisabled={!payroll && !form.category} onClose={closeModal} onSubmit={submit} submitLabel={editingId ? "Update entry" : "Save entry"} isSubmitting={isSubmitting}>
          <div className="grid grid-cols-2 gap-4">
            <FF label="Date"><input type="date" max={todayISO()} className={ic} value={form.expDate} onChange={e => setForm(f => ({ ...f, expDate: e.target.value }))} required /></FF>
            {!payroll && <FF label="Category">
              <SelectField aria-label="Category" value={form.category} onValueChange={value => setForm(f => ({ ...f, category: value }))} required placeholder="Select category">
                {[...new Set([...expenseCategories, "Rent", "Staff Salary", "Utilities", ...(form.category ? [form.category] : [])])].map(c => <SelectOption key={c} value={c}>{c}</SelectOption>)}
              </SelectField>
            </FF>}
            <div className="col-span-2"><FF label="Description"><input className={ic} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} autoCapitalize="words" onBlur={e => { const value = titleCase(e.currentTarget.value); setForm(f => ({ ...f, description: value })); }} placeholder={payroll ? "e.g. Payroll for November 16–30" : "Describe the expense"} required /></FF></div>
            <FF label="Amount"><div className="money-input"><span aria-hidden="true">₱</span><input type="number" min="0.01" step="0.01" className={`${ic} pl-8`} value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="0.00" required /></div></FF>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ── profit analysis ─────────────────────────────────────────────────────────
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function RecordDetails({ title, record, onClose }: { title: string; record: Record<string, unknown> | null; onClose: () => void }) {
  if (!record) return null;
  const entries = Object.entries(record).filter(([key]) => key !== "id" && key !== "empId");
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4" onMouseDown={onClose}>
    <section role="dialog" aria-modal="true" aria-label={title} onMouseDown={e => e.stopPropagation()} className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Button variant="secondary" size="icon" type="button" onClick={onClose} aria-label="Close details" ><X size={18} /></Button>
      </div>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {entries.map(([key, value]) => <div key={key} className="rounded-lg bg-muted/50 p-3">
          <dt className="mb-1 text-xs font-medium section-label text-muted-foreground">{key === "staffName" ? "Staff" : sentenceCase(key.replace(/([A-Z])/g, " $1"))}</dt>
          <dd className="break-words text-sm font-medium">{/status/i.test(key) ? <StatusPill status={String(value ?? "Unknown")} /> : key === "invoiceId" ? formatInvoiceNumber(String(value ?? "—")) : /(?:date|deadline)$/i.test(key) ? fmtDate(String(value ?? "")) : typeof value === "number" && /price|cost|profit|amount|balance|payment/i.test(key) ? php(value) : String(value ?? "—")}</dd>
        </div>)}
      </dl>
    </section>
  </div>;
}

function ProfitAnalysisView({ sales, jobCosts, expenses, onRefresh }: { sales: Sale[]; jobCosts: JobCost[]; expenses: Expense[]; onRefresh: () => void }) {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const invalidRange = !!startDate && !!endDate && startDate > endDate;
  const inSelectedPeriod = (date: string) => (!startDate || date.slice(0, 10) >= startDate) && (!endDate || date.slice(0, 10) <= endDate);
  const selectedSales = sales.filter(s => inSelectedPeriod(s.date));
  const salesByInvoice = new Map(sales.map(s => [s.invoiceId, s]));
  const selectedJobCosts = jobCosts.filter(j => {
    const sale = salesByInvoice.get(j.invoiceId);
    return Boolean(sale && inSelectedPeriod(sale.date));
  });
  const selectedExpenses = expenses.filter(e => inSelectedPeriod(e.expDate));
  const totalRevenue = selectedSales.reduce((a, s) => a + s.price, 0);
  const totalCost = selectedJobCosts.reduce((a, j) => a + j.totalCost, 0);
  const grossProfit = totalRevenue - totalCost;
  const totalExp = selectedExpenses.reduce((a, e) => a + e.amount, 0);
  const netProfit = grossProfit - totalExp;
  const netMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
  const dates = [...selectedSales.map(sale => sale.date), ...selectedExpenses.map(expense => expense.expDate)].sort();
  const firstMonth = (startDate || dates[0] || todayISO()).slice(0, 7);
  const lastMonth = (endDate || dates[dates.length - 1] || todayISO()).slice(0, 7);
  const [firstYear, firstNumber] = firstMonth.split("-").map(Number);
  const [lastYear, lastNumber] = lastMonth.split("-").map(Number);
  const chartData = Array.from({ length: Math.max(0, (lastYear - firstYear) * 12 + lastNumber - firstNumber + 1) }, (_, offset) => {
    const date = new Date(firstYear, firstNumber - 1 + offset, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const revenue = selectedSales.filter(s => s.date.startsWith(key)).reduce((sum, s) => sum + s.price, 0);
    const cost = selectedJobCosts.filter(j => salesByInvoice.get(j.invoiceId)?.date.startsWith(key)).reduce((sum, j) => sum + j.totalCost, 0);
    return { month: date.toLocaleDateString("en-PH", { month: "short", year: "numeric" }), revenue, cost };
  });
  const comparisonTotals = [
    { label: "Revenue", value: totalRevenue, color: "var(--primary)" },
    { label: "Job cost", value: totalCost, color: "var(--chart-2)" },
    { label: "Expenses", value: totalExp, color: "var(--chart-4)" },
  ];
  const bridgeMax = Math.max(1, totalRevenue, totalCost, totalExp, Math.abs(netProfit));
  const rangeLabel = startDate || endDate ? `${startDate ? fmtDate(startDate) : "Beginning"} – ${endDate ? fmtDate(endDate) : "Present"}` : "All dates";

  const rankedCategories = Object.entries(selectedExpenses.reduce((totals, expense) => {
    const category = expenseCategory(expense.category);
    totals[category] = (totals[category] ?? 0) + expense.amount;
    return totals;
  }, {} as Record<string, number>))
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  const topCategories = rankedCategories.slice(0, 5).map(category => ({ ...category, color: expenseCategoryColor(category.name) }));
  const remainingCategories = rankedCategories.slice(5);
  const otherTotal = remainingCategories.reduce((sum, category) => sum + category.value, 0);
  const expenseDonut = [
    ...topCategories,
    ...(remainingCategories.length ? [{ name: "Other", value: otherTotal, color: "var(--muted-foreground)" }] : []),
  ];
  const expenseShare = (value: number) => totalExp > 0 ? value / totalExp * 100 : 0;

  const costedJobCosts = selectedJobCosts.filter(job => job.totalCost > 0);
  const byService = (["Custom", "Repair", "Resize", "Cleaning"] as ServiceType[]).map(type => {
    const jcs = costedJobCosts.filter(j => salesByInvoice.get(j.invoiceId)?.serviceType === type);
    const margin = jcs.length ? jcs.reduce((a, j) => a + j.marginPct, 0) / jcs.length : 0;
    return { type, margin: parseFloat(margin.toFixed(1)), count: jcs.length };
  }).sort((a, b) => b.margin - a.margin || a.type.localeCompare(b.type));
  const marginMin = Math.min(0, ...byService.map(row => row.margin));
  const marginMax = Math.max(0, ...byService.map(row => row.margin));
  const marginSpan = marginMax - marginMin || 1;
  const marginZero = -marginMin / marginSpan * 100;

  const cardCls = "report-card border border-border rounded-xl";

  return (
    <div className="reports-view space-y-6">
      <PageHeader title="Reports" description={`Financial summary · ${rangeLabel}`} action={<div className="flex flex-wrap items-center justify-end gap-3"><DateRangePicker startDate={startDate} endDate={endDate} onChange={(start, end) => { setStartDate(start); setEndDate(end); }} label="Report date range" /><Button variant="secondary" onClick={onRefresh}>Refresh</Button></div>} />
      {invalidRange && <p role="alert" className="text-sm text-danger">The end date must be on or after the start date.</p>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: "Gross profit", val: php(grossProfit), sub: "Revenue minus job costs", cls: grossProfit < 0 ? "text-warning" : "" },
          { label: "Total expenses", val: php(totalExp), sub: "Operating expenses", cls: "" },
          { label: "Net profit", val: php(netProfit), sub: `${pct(netMargin)} net margin`, cls: netProfit < 0 ? "text-warning" : "", primary: true },
        ].map(k => (
          <section key={k.label} className={cardCls} data-primary={k.primary}>
            <h2 className="report-metric-label">{k.label}</h2>
            <div className={`report-metric-value ${k.cls}`}>{k.val}</div>
            <p className="report-caption">{k.sub}</p>
          </section>
        ))}
      </div>

      <div className="grid grid-cols-12 gap-5">
        <section aria-labelledby="monthly-revenue-title" className={cardCls + " col-span-12 min-w-0 xl:col-span-7"}>
          <div className="mb-4"><h2 id="monthly-revenue-title" className="report-heading">Monthly revenue vs. job cost</h2></div>
          <div className="mb-5 flex items-center gap-5 text-xs text-muted-foreground" aria-label="Chart legend">
            {comparisonTotals.slice(0, 2).map(item => <span key={item.label} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden="true" />{item.label}</span>)}
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart accessibilityLayer data={chartData} barGap={4} barCategoryGap="25%" margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="month" tick={{ fill: "var(--muted-foreground)", fontSize: 12, fontFamily: "Inter" }} axisLine={false} tickLine={false} tickMargin={12} />
              <YAxis width={64} tick={{ fill: "var(--muted-foreground)", fontSize: 12, fontFamily: "Inter" }} axisLine={false} tickLine={false} tickFormatter={v => "₱" + new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(v)} />
              <Tooltip content={<ChartTip />} cursor={{ fill: "var(--muted)", opacity: 0.5 }} />
              <Bar isAnimationActive={false} dataKey="revenue" name="Revenue" fill="var(--primary)" radius={[3, 3, 0, 0]} maxBarSize={32} />
              <Bar isAnimationActive={false} dataKey="cost" name="Job cost" fill="var(--chart-2)" radius={[3, 3, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </section>

        <section aria-labelledby="profit-bridge-title" className={cardCls + " col-span-12 min-w-0 self-start xl:col-span-5"}>
          <h2 id="profit-bridge-title" className="report-heading">Profit bridge</h2>
          <p className="report-caption">Revenue − Job cost − Expenses = Net · {rangeLabel}</p>
          <div className="profit-bridge mt-6" aria-label={`Revenue ${php(totalRevenue)} minus job cost ${php(totalCost)} minus expenses ${php(totalExp)} equals net ${php(netProfit)}`}>
            {[{ label: "Revenue", value: totalRevenue, color: "var(--primary)", sign: "" }, { label: "Job cost", value: totalCost, color: "var(--chart-2)", sign: "−" }, { label: "Expenses", value: totalExp, color: "var(--chart-4)", sign: "−" }, { label: "Net", value: netProfit, color: netProfit < 0 ? "var(--danger)" : "var(--success)", sign: "=" }].map((item, index) => <div key={item.label} className="profit-bridge-step" style={{ "--bridge-color": item.color, "--bridge-width": `${Math.min(100, Math.abs(item.value) / bridgeMax * 100)}%` } as React.CSSProperties}>
              <span className="profit-bridge-label"><span className="profit-bridge-sign" aria-hidden="true">{item.sign}</span>{item.label}</span><strong>{index === 3 && netProfit < 0 ? "− " : ""}{php(Math.abs(item.value))}</strong><span className="profit-bridge-track" aria-hidden="true"><i /></span>
            </div>)}
          </div>
        </section>
      </div>

      <section aria-labelledby="expense-breakdown-title" className={cardCls}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="expense-breakdown-title" className="report-heading">Expense breakdown</h2>
            <p className="report-caption">Top five categories · {rangeLabel}</p>
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="secondary" type="button" className="text-xs">See all<span className="sr-only"> expense categories</span></Button>
            </SheetTrigger>
            <SheetContent className="w-full sm:max-w-lg">
              <SheetHeader className="border-b border-border p-6 pr-12">
                <SheetTitle>All expense categories</SheetTitle>
                <SheetDescription>{rangeLabel} · {php(totalExp)} total expenses. Ranked by amount; shares use the full period total.</SheetDescription>
              </SheetHeader>
              <div className="min-h-0 overflow-y-auto px-6 pb-6">
                {rankedCategories.length ? <table className="w-full text-sm">
                  <thead><tr className="border-b border-border text-xs section-label text-muted-foreground"><th scope="col" className="py-3 text-left font-medium">Category</th><th scope="col" className="py-3 text-right font-medium">Amount</th><th scope="col" className="py-3 pl-3 text-right font-medium">Share</th></tr></thead>
                  <tbody>{rankedCategories.map((category, index) => <tr key={category.name} className="border-b border-border">
                    <th scope="row" className="py-4 pr-3 text-left font-normal"><span className="mr-2 text-xs text-muted-foreground">{index + 1}.</span>{category.name}</th>
                    <td className="py-4 text-right tabular-nums">{php(category.value)}</td>
                    <td className="py-4 pl-3 text-right tabular-nums text-muted-foreground">{expenseShare(category.value).toFixed(1)}%</td>
                  </tr>)}</tbody>
                </table> : <p className="py-8 text-sm text-muted-foreground">No expenses in this period.</p>}
              </div>
            </SheetContent>
          </Sheet>
        </div>
        {totalExp > 0 ? <div className="mt-6 grid grid-cols-12 items-center gap-8">
          <div className="relative col-span-12 mx-auto h-[260px] w-[260px] max-w-full lg:col-span-5" role="img" aria-label={`Expense share by category: ${expenseDonut.map(category => `${category.name} ${expenseShare(category.value).toFixed(1)}%`).join(", ")}`}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie isAnimationActive={false} data={expenseDonut} cx="50%" cy="50%" innerRadius={83} outerRadius={115} paddingAngle={2} dataKey="value" nameKey="name" stroke="var(--card)" strokeWidth={2}>
                  {expenseDonut.map((category, index) => <Cell key={`${index}-${category.name}`} fill={category.color} />)}
                </Pie>
                <Tooltip content={<ChartTip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-14 text-center">
              <span className="text-xs section-label text-muted-foreground">Total expenses</span>
              <span className="mt-2 max-w-full break-words text-xl font-semibold leading-tight tracking-tight tabular-nums">{php(totalExp)}</span>
            </div>
          </div>
          <div className="col-span-12 min-w-0 lg:col-span-7">
            <ol className="space-y-5">
              {topCategories.map((category, index) => <li key={category.name}>
                <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                  <span className="w-4 text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                  <span className="min-w-0 flex-1 font-medium">{category.name}</span>
                  <span className="font-semibold tabular-nums">{php(category.value)}</span>
                  <span className="w-14 text-right text-xs tabular-nums text-muted-foreground">{expenseShare(category.value).toFixed(1)}%</span>
                </div>
                <div className="ml-7 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full" style={{ width: `${expenseShare(category.value)}%`, backgroundColor: category.color }} /></div>
              </li>)}
            </ol>
            {remainingCategories.length > 0 && <div className="mt-5 border-t border-border pt-4">
              <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                <span className="h-2 w-4 shrink-0 rounded-sm bg-muted" aria-hidden="true" />
                <span className="flex-1">Other <span className="text-xs text-muted-foreground">({remainingCategories.length} categories)</span></span>
                <span className="font-semibold tabular-nums">{php(otherTotal)}</span>
                <span className="w-14 text-right text-xs tabular-nums text-muted-foreground">{expenseShare(otherTotal).toFixed(1)}%</span>
              </div>
              <div className="ml-7 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full bg-muted" style={{ width: `${expenseShare(otherTotal)}%` }} /></div>
            </div>}
          </div>
        </div> : <p className="py-12 text-center text-sm text-muted-foreground">No expense amounts to display for this period.</p>}
      </section>

      <section aria-labelledby="average-margin-title" className={cardCls}>
        <h2 id="average-margin-title" className="report-heading">Average margin by service type</h2>
        <p className="report-caption">Only costed jobs count · sorted by average margin, highest first.</p>
        <ol className="service-margin-chart mt-6" aria-label="Average margin and costed job count by service type">
          {byService.map(row => <li key={row.type} className="service-margin-row">
            <span className="service-margin-label">{row.type}</span>
            <span className="service-margin-track" aria-hidden="true">
              <span className="service-margin-zero" style={{ left: `${marginZero}%` }} />
              <span className="service-margin-bar" style={{ left: `${(Math.min(0, row.margin) - marginMin) / marginSpan * 100}%`, width: `${Math.abs(row.margin) / marginSpan * 100}%`, backgroundColor: row.margin < 0 ? "var(--danger)" : "var(--chart-4)" }} />
            </span>
            <span className="service-margin-value"><strong>{row.margin.toFixed(1)}%</strong><span>{row.count} {row.count === 1 ? "job" : "jobs"}</span></span>
          </li>)}
        </ol>
      </section>
    </div>
  );
}

// ── header kpi card ─────────────────────────────────────────────────────────
const reviewPageSize = 25;
const resultPageCount = (total: number) => Math.max(1, Math.ceil(total / reviewPageSize));
const resultPage = (page: number, total: number) => Math.min(page, resultPageCount(total));

function ResultsPagination({ page, total, label, onChange }: { page: number; total: number; label: string; onChange: (page: number) => void }) {
  const pages = resultPageCount(total);
  if (pages === 1) return null;
  return <div className="expense-pagination">
    <p role="status">{(page - 1) * reviewPageSize + 1}–{Math.min(page * reviewPageSize, total)} of {total} {label}</p>
    <Button variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
    <span>Page {page} of {pages}</span>
    <Button variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</Button>
  </div>;
}

const approvalStatuses = ["PENDING", "APPROVED", "REJECTED"] as const;
type ApprovalStatus = typeof approvalStatuses[number];

function ApprovalFields({ fields }: { fields: ReturnType<typeof approvalContext>["summary"] }) {
  return <dl className="approval-fields">{fields.map(({ label, value }) => <div key={label}>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>)}</dl>;
}

function ApprovalQueueView({ requestId, onResolved, onPendingCountChange }: { requestId: string | null; onResolved: () => void; onPendingCountChange: (count: number) => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useViewParam<ApprovalStatus>("approvalStatus", "PENDING", value => approvalStatuses.includes(value));
  const [page, setPage] = useViewParam<number>("approvalPage", 1);
  const [loading, setLoading] = useState(true);
  const { search, state } = useLocation();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [rejecting, setRejecting] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => apiFetch(BASE_URL + "/approvals").then(async response => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Approval requests could not be loaded.");
    const requests = asRows(data);
    setRows(requests); setError("");
    onPendingCountChange(requests.filter(row => row.status === "PENDING").length);
  }).catch(err => setError(readableError(err instanceof Error ? err.message : "Approval requests could not be loaded."))).finally(() => setLoading(false));
  useEffect(() => { void load(); }, []);
  const undo = async (row: any) => {
    try {
      const response = await apiFetch(`${BASE_URL}/approvals/${encodeURIComponent(row.requestId)}/undo`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "The approval could not be undone.");
      notify(data.message ?? "Approval undone."); await load(); onResolved();
    } catch (err) { notify(err instanceof Error ? err.message : "The approval could not be undone."); }
  };
  const resolve = async (row: any, action: "approve" | "reject", note = "") => {
    try {
      const response = await apiFetch(BASE_URL + "/approvals/" + encodeURIComponent(row.requestId) + "/" + action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Approval could not be completed.");
      if (action === "approve") notify({ message: data.message ?? "Change approved.", actionLabel: "Undo", onAction: () => { void undo(data.request ?? row); } });
      else notify(data.message ?? "Change rejected.");
      await load();
      onResolved();
      return true;
    } catch (err) { notify(err instanceof Error ? err.message : "Approval could not be completed."); return false; }
  };
  const counts = { PENDING: rows.filter(row => row.status === "PENDING").length, APPROVED: rows.filter(row => row.status === "APPROVED").length, REJECTED: rows.filter(row => row.status === "REJECTED").length };
  const matchingRows = rows.filter(row => requestId ? row.requestId === requestId : row.status === activeTab);
  const currentPage = resultPage(page, matchingRows.length);
  const visibleRows = matchingRows.slice((currentPage - 1) * reviewPageSize, currentPage * reviewPageSize);
  const toggleSelection = (requestId: string) => setSelected(current => { const next = new Set(current); next.has(requestId) ? next.delete(requestId) : next.add(requestId); return next; });
  const approveSelected = async () => {
    const targets = matchingRows.filter(row => row.status === "PENDING" && selected.has(row.requestId));
    if (!targets.length) return;
    setBusy(true);
    try {
      const remaining = new Set(selected);
      for (const row of targets) {
        if (await resolve(row, "approve")) remaining.delete(row.requestId);
      }
      setSelected(remaining);
    } finally {
      setBusy(false);
    }
  };
  return <div className="space-y-4">
    <PageHeader title={requestId ? "Approval request" : "Approvals"} description="Staff edits and archive requests leave records unchanged until approved." action={<Button variant="secondary" onClick={load}>Refresh</Button>} />
    {error && <p role="alert" className="rounded-lg bg-danger-tint p-3 text-sm text-danger">{error}</p>}
    {requestId && <Button asChild variant="secondary"><Link to={viewHref("APPROVALS", search)} state={state}>All approval requests</Link></Button>}
    <Tabs.Root value={activeTab} onValueChange={value => { setActiveTab(value as ApprovalStatus); setPage(1); setSelected(new Set()); }} className="space-y-4">
    {!requestId && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
      <Tabs.List aria-label="Approval status" className="flex gap-1">{approvalStatuses.map(status => <Tabs.Trigger key={status} value={status} disabled={busy} className={`approval-tab ${activeTab === status ? "approval-tab-active" : ""}`}>{sentenceCase(status)} <span>{counts[status]}</span></Tabs.Trigger>)}</Tabs.List>
      {activeTab === "PENDING" && <Button variant="secondary" disabled={!selected.size || busy} onClick={() => void approveSelected()}>{busy ? "Approving…" : `Approve selected${selected.size ? ` (${selected.size})` : ""}`}</Button>}
    </div>}
    <Tabs.Content value={activeTab} {...(requestId ? { role: "region", "aria-label": "Request details", "aria-labelledby": undefined } : {})} className="space-y-4">
    {loading && <p role="status">Loading approval requests…</p>}
    {!visibleRows.length && !error && !loading && <div className="rounded-xl border border-border bg-card p-10 text-center"><p className="text-base font-medium">{requestId ? "Approval request unavailable" : "All caught up"}</p>{!requestId && <p className="mt-1 text-sm text-muted-foreground">There are no {sentenceCase(activeTab).toLowerCase()} approval requests.</p>}</div>}
    {visibleRows.map(row => {
      const requester = row.requester?.empName ?? row.requester?.empRole ?? "Staff";
      const changes = approvalChanges(row.beforeData, row.proposedData);
      const context = approvalContext(row.entityType, row.entityId, row.beforeData);
      const action = row.action === "DELETE" ? "Archive" : "Edit";
      return <article key={row.requestId} className="rounded-xl border border-border bg-card p-5 approval-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 gap-3">
            {!requestId && row.status === "PENDING" && <input disabled={busy} aria-label={`Select ${action.toLowerCase()} request for ${context.subject}, ${context.primaryId}`} type="checkbox" checked={selected.has(row.requestId)} onChange={() => toggleSelection(row.requestId)} className="mt-1 self-start" />}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={row.action === "DELETE" ? "danger" : "neutral"}>{action}</Badge>
                <Badge status={row.status}>{sentenceCase(row.status)}</Badge>
              </div>
              <h2 className="mt-2 text-base font-semibold [overflow-wrap:anywhere]">{context.subject}</h2>
              <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">{context.type === "Sale" ? "Invoice" : context.type} · {context.primaryId}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span>Requested by {requester}</span>
                <time dateTime={row.createdAt} title={new Date(row.createdAt).toLocaleString("en-PH")}>{relativeTime(row.createdAt)}</time>
              </div>
            </div>
          </div>
          {row.status === "PENDING" && <div className="flex gap-2"><Button variant="secondary" type="button" disabled={busy} onClick={() => { setRejecting(row); setRejectReason(""); }} className="text-sm">Reject</Button><Button variant="primary" type="button" disabled={busy} onClick={() => void resolve(row, "approve")} className="text-sm">Approve</Button></div>}
        </div>
        {(context.description || context.summary.length > 0 || context.more.length > 0) && <div className="approval-record mt-4">
          {context.description && <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{context.description}</p>}
          {context.summary.length > 0 && <ApprovalFields fields={context.summary} />}
          {context.more.length > 0 && <details open={requestId ? true : undefined}>
            <summary>More record details</summary>
            <ApprovalFields fields={context.more} />
          </details>}
        </div>}
        {row.action === "UPDATE" && <div className="mt-4 border-t border-border pt-3">
          <table className="approval-diff">
            <caption className="pb-2 text-left text-sm font-semibold">Proposed changes</caption>
            <thead><tr><th scope="col">Field</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
            <tbody>{changes.length ? changes.map(change => <tr key={change.key}><th scope="row">{change.label}</th><td className="approval-before">{approvalValue(change.initialValue, change.key)}</td><td className="approval-after">{approvalValue(change.editedValue, change.key)}</td></tr>) : <tr><td colSpan={3} className="text-muted-foreground">No value changes were detected.</td></tr>}</tbody>
          </table>
        </div>}
        {row.reviewedAt && <div className="mt-4 border-t border-border pt-3 text-sm text-muted-foreground">
          <p>Reviewed by {row.reviewer?.empName ?? "Admin"} · <time dateTime={row.reviewedAt}>{new Date(row.reviewedAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })}</time></p>
          {row.reviewerNote && <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{row.reviewerNote}</p>}
        </div>}
      </article>
    })}
    {!requestId && <ResultsPagination page={currentPage} total={matchingRows.length} label="requests" onChange={setPage} />}
    </Tabs.Content>
    </Tabs.Root>
    {rejecting && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-overlay backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="reject-title"><div className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-2xl"><h2 id="reject-title" className="text-base font-semibold">Reject request</h2><label className="mt-4 block text-sm text-muted-foreground" htmlFor="reject-reason">Reason <span className="text-xs">(optional)</span></label><textarea id="reject-reason" value={rejectReason} onChange={event => setRejectReason(event.target.value)} maxLength={500} rows={3} className="mt-1 w-full rounded-md border border-border bg-background p-2 text-sm" placeholder="Explain why this request was rejected" /><div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setRejecting(null)}>Cancel</Button><Button variant="danger" onClick={() => { void resolve(rejecting, "reject", rejectReason); setRejecting(null); }}>Reject</Button></div></div></div>}
  </div>;
}

function AuditLogsView() {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [userFilter, setUserFilter] = useState("All");
  const [roleFilter, setRoleFilter] = useState("All");
  const [actionFilter, setActionFilter] = useState("All");
  const [recordFilter, setRecordFilter] = useState("All");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [showAuthEvents, setShowAuthEvents] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const load = () => apiFetch(BASE_URL + "/audit-logs?limit=200").then(async response => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Audit logs could not be loaded.");
    setRows(asRows(data)); setError("");
  }).catch(err => setError(readableError(err instanceof Error ? err.message : "Audit logs could not be loaded.")));
  useEffect(() => { void load(); }, []);
  const actionLabel = (action: string) => ({ POST: "Created", PUT: "Updated", PATCH: "Updated", DELETE: "Deleted", LOGIN: "Logged in", LOGOUT: "Logged out", LOGIN_FAILED: "Login failed", POST_REQUESTED: "Creation requested", PUT_REQUESTED: "Update requested", DELETE_REQUESTED: "Deletion requested", APPROVAL_APPROVED: "Request approved", APPROVAL_REJECTED: "Request rejected", APPROVAL_UNDONE: "Approval undone" } as Record<string, string>)[action] ?? sentenceCase(action);
  const actionVariant = (action: string) => ["POST", "LOGIN", "APPROVAL_APPROVED"].includes(action) ? "success" as const : ["DELETE", "DELETE_REQUESTED", "LOGIN_FAILED", "APPROVAL_REJECTED"].includes(action) ? "danger" as const : ["POST_REQUESTED", "PUT_REQUESTED", "PATCH", "PUT"].includes(action) ? "warning" as const : "neutral" as const;
  const authEvent = (action: string) => ["LOGIN", "LOGOUT", "LOGIN_FAILED"].includes(action);
  const recordNames: Record<string, string> = { SALE: "Sale", JOB_COST: "Job", EXPENSE: "Expense", INVENTORY: "Inventory item", INQUIRY: "Inquiry", CLIENT: "Client", EMPLOYEE: "Employee", APPROVAL: "Approval" };
  const recordIcon = (type: string) => ({ SALE: Receipt, JOB_COST: BriefcaseBusiness, EXPENSE: DollarSign, INVENTORY: Package, INQUIRY: MessageSquare, CLIENT: UserRound, EMPLOYEE: UserRound, APPROVAL: ShieldCheck } as Record<string, typeof Receipt>)[type] ?? ScrollText;
  const findRecordId = (value: any, type: string, depth = 0): string | null => {
    if (!value || typeof value !== "object" || depth > 5) return null;
    const keys: Record<string, string[]> = { SALE: ["invoiceId", "id"], JOB_COST: ["jobCostId", "id"], EXPENSE: ["expenseId", "id"], INVENTORY: ["referenceId", "id"], INQUIRY: ["inquiryId", "id"], CLIENT: ["clientId", "id"], EMPLOYEE: ["empId", "id"], APPROVAL: ["invoiceId", "jobCostId", "expenseId", "inquiryId", "clientId", "id"] };
    for (const key of keys[type] ?? []) if (typeof value[key] === "string" && value[key]) return value[key];
    for (const child of Object.values(value)) { const found = findRecordId(child, type, depth + 1); if (found) return found; }
    return null;
  };
  const users = [...new Map(rows.map(row => [
    String(row.actorEmpId ?? row.actorName ?? "Unknown user"),
    String(row.actorName ?? "Unknown staff"),
  ])).entries()].sort(([, a], [, b]) => a.localeCompare(b));
  const roles = [...new Set(rows.map(row => String(row.actorRole ?? "Unknown")))].sort();
  const actions = [...new Set(rows.map(row => actionLabel(String(row.action ?? ""))))].sort();
  const recordTypes = [...new Set(rows.map(row => String(row.entityType ?? "Other")))].sort();
  const filtered = rows.filter(row => {
    const action = String(row.action ?? "");
    const date = String(row.createdAt ?? "").slice(0, 10);
    return (showAuthEvents || !authEvent(action)) && (userFilter === "All" || String(row.actorEmpId ?? row.actorName ?? "Unknown user") === userFilter) && (roleFilter === "All" || row.actorRole === roleFilter) && (actionFilter === "All" || actionLabel(action) === actionFilter) && (recordFilter === "All" || (row.entityType ?? "Other") === recordFilter) && (!startDate || date >= startDate) && (!endDate || date <= endDate);
  });
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const toggleExpanded = (id: string) => setExpanded(previous => { const next = new Set(previous); next.has(id) ? next.delete(id) : next.add(id); return next; });
  const renderDiff = (row: any) => {
    const details = row.details && typeof row.details === "object" ? row.details : {};
    const before = details.before && typeof details.before === "object" ? details.before : {};
    const after = details.after && typeof details.after === "object" ? details.after : details.body && typeof details.body === "object" ? details.body : {};
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]) && !["id", "createdAt", "updatedAt", "deletedAt"].includes(key));
    return <div className="mt-2 overflow-x-auto rounded-lg border border-border"><table className="w-full text-xs"><thead><tr><th className={thc}>Field</th><th className={thc}>Before</th><th className={thc}>After</th></tr></thead><tbody>
      {keys.map(key => <tr key={key} className="border-t border-border"><th scope="row" className="px-3 py-2 text-left font-medium">{approvalFieldLabel(key)}</th><td className="px-3 py-2 text-muted-foreground">{approvalValue(before[key], key)}</td><td className="px-3 py-2 text-success">{approvalValue(after[key], key)}</td></tr>)}
      {!keys.length && <tr><td colSpan={3} className="px-3 py-4 text-muted-foreground">{details.before === undefined ? "No previous values were recorded for this event." : "No field changes were recorded."}</td></tr>}
    </tbody></table></div>;
  };
  return <div className="space-y-4">
    <PageHeader title="Audit logs" description="Recent sign-ins, changes, archive requests, and Admin decisions." action={<Button variant="secondary" onClick={load}>Refresh</Button>} />
    {error && <p className="rounded-lg bg-danger-tint p-3 text-sm text-danger">{error}</p>}
    <div className="audit-filter-toolbar rounded-xl border border-border bg-card p-3">
      <div className="audit-filter-field"><span>Staff</span><SelectField aria-label="Filter by Staff" value={userFilter} onValueChange={value => { setUserFilter(value); setPage(1); }}><SelectOption value="All">All staff</SelectOption>{users.map(([id, label]) => <SelectOption key={id} value={id}>{label}</SelectOption>)}</SelectField></div>
      <div className="audit-filter-field"><span>Role</span><SelectField aria-label="Filter by role" value={roleFilter} onValueChange={value => { setRoleFilter(value); setPage(1); }}><SelectOption value="All">All roles</SelectOption>{roles.map(role => <SelectOption key={role} value={role}>{role}</SelectOption>)}</SelectField></div>
      <div className="audit-filter-field"><span>Action type</span><SelectField aria-label="Filter by action type" value={actionFilter} onValueChange={value => { setActionFilter(value); setPage(1); }}><SelectOption value="All">All actions</SelectOption>{actions.map(action => <SelectOption key={action} value={action}>{action}</SelectOption>)}</SelectField></div>
      <div className="audit-filter-field"><span>Record type</span><SelectField aria-label="Filter by record type" value={recordFilter} onValueChange={value => { setRecordFilter(value); setPage(1); }}><SelectOption value="All">All record types</SelectOption>{recordTypes.map(type => <SelectOption key={type} value={type}>{recordNames[type] ?? sentenceCase(type)}</SelectOption>)}</SelectField></div>
      <div className="audit-filter-date"><span>Date range</span><DateRangePicker startDate={startDate} endDate={endDate} onChange={(start, end) => { setStartDate(start); setEndDate(end); setPage(1); }} label="Audit date range" /></div>
      <label className="audit-filter-auth"><input type="checkbox" checked={showAuthEvents} onChange={event => { setShowAuthEvents(event.target.checked); setPage(1); }} />Show auth events</label>
    </div>
    <div className="overflow-x-auto rounded-xl border border-border"><table className="w-full min-w-[850px] text-sm font-sans"><thead className="sticky top-0 z-10"><tr>{["When", "Staff", "Role", "Action", "Record"].map(label => <th key={label} className={thc}>{label}</th>)}</tr></thead><tbody>
      {visible.map(row => {
        const action = String(row.action ?? "");
        const type = String(row.entityType ?? "");
        const Icon = recordIcon(type);
        const hintedType = String(row.details?.targetEntityType ?? row.details?.recordType ?? row.details?.entityType ?? row.details?.after?.entityType ?? row.details?.body?.entityType ?? "SALE").toUpperCase();
        const detailType = hintedType === "APPROVAL" ? "SALE" : hintedType;
        const recordId = type === "APPROVAL"
          ? findRecordId(row.details, detailType) ?? findRecordId(row.details, "SALE")
          : row.entityId ?? findRecordId(row.details?.after, type) ?? findRecordId(row.details?.body, type);
        const recordLabel = type === "APPROVAL"
          ? `Approval for ${recordNames[detailType] ?? "Sale"}${recordId ? ` ${recordId}` : ""}`
          : `${recordNames[type] ?? (type ? sentenceCase(type) : "System event")} ${recordId ?? "—"}`;
        const expandedRow = expanded.has(row.logId);
        return <Fragment key={row.logId}><TRow onClick={() => toggleExpanded(row.logId)}>
          <td className={tdc}><time dateTime={row.createdAt} title={new Date(row.createdAt).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "medium" })}>{relativeTime(row.createdAt)}</time></td>
          <td className={tdc + " font-medium"}>{row.actorName || "Unknown staff"}</td><td className={tdc}><Badge variant="neutral" status={sentenceCase(String(row.actorRole ?? "Unknown"))} /></td>
          <td className={tdc}><Badge variant={actionVariant(action)} status={actionLabel(action)} /></td>
          <td className={tdc}><button type="button" aria-expanded={expandedRow} onClick={event => { event.stopPropagation(); toggleExpanded(row.logId); }} className="inline-flex items-center gap-2 text-sm text-primary hover:underline"><Icon size={14} aria-hidden="true" />{recordLabel}</button></td>
        </TRow>{expandedRow && <tr className="bg-muted/20"><td colSpan={5} className="px-4 pb-4"><div className="text-xs text-muted-foreground">{row.details?.path ?? "System event"}{row.details?.statusCode ? ` · HTTP ${row.details.statusCode}` : ""}</div>{renderDiff(row)}</td></tr>}</Fragment>;
      })}
      {!visible.length && !error && <EmptyRow cols={5} />}
    </tbody></table></div>
    <div className="expense-pagination"><p>{filtered.length ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filtered.length)} of ${filtered.length} events` : "0 events"}</p><div className="pagination-size">Rows per page <SelectField aria-label="Audit rows per page" value={pageSize} onValueChange={value => { setPageSize(Number(value)); setPage(1); }}>{[10, 25, 50, 100].map(size => <SelectOption key={size} value={size}>{size}</SelectOption>)}</SelectField></div><Button variant="secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</Button><span>Page {currentPage} of {pages}</span><Button variant="secondary" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Next</Button></div>
  </div>;
}

// ── app ────────────────────────────────────────────────────────────────────
function AppContent() {
  const [user, setUser] = useState<any>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem("nilo-theme-v2") === "dark"; }
    catch { return false; }
  });
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(search);
  const requestedTab = TABS.find(value => value.toLowerCase().replaceAll("_", "-") === params.get("view")) ?? "DASHBOARD";
  const tab = String(user?.empRole ?? "").toLowerCase() !== "admin" && adminTabs.includes(requestedTab) ? "DASHBOARD" : requestedTab;
  const requestId = tab === "APPROVALS" ? params.get("request") : null;
  const mainRef = useRef<HTMLElement>(null);
  const setTab = (destination: Tab) => navigate(viewHref(destination, window.location.search), { state });
  useEffect(() => { mainRef.current?.focus(); }, [tab, requestId, user?.empId, user?.mustChangePassword]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [startMonth, setStartMonth] = useState(0);
  const [endMonth, setEndMonth] = useState(new Date().getMonth());
  const [viewRecord, setViewRecord] = useState<{ title: string; record: Record<string, unknown> } | null>(null);
  const [selectedInquiryForCosting, setSelectedInquiryForCosting] = useState<string | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [jobCosts, setJobCosts] = useState<JobCost[]>([]);
  const [inventory, setInventory] = useState<InvEntry[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState("");
  const [goldLoading, setGoldLoading] = useState(true);
  const [goldRate, setGoldRate] = useState<number | null>(null);
  const [goldInfo, setGoldInfo] = useState<{ source: string; updatedAt: string; stale: boolean; warning?: string; fxUpdatedAt?: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [confirmation, setConfirmation] = useState<ConfirmationRequest | null>(null);
  const isAdmin = String(user?.empRole ?? "").toLowerCase() === "admin";

  useEffect(() => {
    if (!user?.empId || user.mustChangePassword || !isAdmin) {
      setPendingApprovalCount(0);
      return;
    }
    let active = true;
    let loading = false;
    const refresh = async () => {
      if (loading) return;
      loading = true;
      try {
        const rows = await loadDashboardApprovals();
        if (active) setPendingApprovalCount(rows.filter(row => row.status === "PENDING").length);
      } catch { /* Keep the last known count when a background refresh fails. */ }
      finally { loading = false; }
    };
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [user?.empId, user?.mustChangePassword, isAdmin, reloadKey, tab]);

  // Apply dark class and persist preference
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    const themeColor = getComputedStyle(document.documentElement).getPropertyValue("--background").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColor);
    try { localStorage.setItem("nilo-theme-v2", dark ? "dark" : "light"); } catch { }
  }, [dark]);

  // Restore the server-side session before loading any business data.
  useEffect(() => {
    let active = true;
    apiFetch(BASE_URL + "/auth/me").then(async response => {
      if (!response.ok) return null;
      return (await response.json()).user ?? null;
    }).then(foundUser => { if (active) setUser(foundUser); })
      .catch(() => { if (active) setUser(null); })
      .finally(() => { if (active) setAuthReady(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!user?.empId || user.mustChangePassword) {
      setSales([]); setJobCosts([]); setInventory([]); setInquiries([]); setExpenses([]);
      return;
    }
    let active = true;
    setDataLoading(true); setDataError("");
    const load = async (path: string) => {
      const response = await apiFetch(BASE_URL + path);
      const data = await response.json();
      if (response.status === 401) throw Object.assign(new Error(data.error ?? "Session expired."), { unauthorized: true });
      if (!response.ok) throw new Error(data.error ?? "Data could not be loaded.");
      return data;
    };
    Promise.all([load("/sales"), load("/job-cost"), load("/inventory"), load("/inquiries"), load("/expenses")])
      .then(([salesRows, jobRows, inventoryRows, inquiryRows, expenseRows]) => {
        if (!active) return;
        setSales(asRows(salesRows).map(normalizeSale)); setJobCosts(asRows(jobRows).map(normalizeJobCost));
        setInventory(asRows(inventoryRows).map(normalizeInventory)); setInquiries(asRows(inquiryRows).map(normalizeInquiry));
        setExpenses(asRows(expenseRows).map(normalizeExpense));
      })
      .catch(error => {
        if (!active) return;
        if ((error as { unauthorized?: boolean }).unauthorized) { setUser(null); setAuthReady(true); }
        else setDataError("Dashboard data could not be loaded.");
      }).finally(() => { if (active) setDataLoading(false); });
    return () => { active = false; };
  }, [user?.empId, user?.mustChangePassword, reloadKey]);

  useEffect(() => {
    if (!user?.empId || user.mustChangePassword) return;
    const controller = new AbortController();
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const paths = tab === "DAILY_SALES" ? ["/job-cost", "/sales"] : ["/job-cost"];
        await Promise.all(paths.map(async path => {
          const response = await apiFetch(BASE_URL + path, { signal: controller.signal });
          if (!response.ok) return;
          const rows = asRows(await response.json());
          if (controller.signal.aborted) return;
          if (path === "/sales") setSales(rows.map(normalizeSale));
          else setJobCosts(rows.map(normalizeJobCost));
        }));
      } catch { /* Keep the last loaded sales until the next refresh. */ }
    };
    if (tab === "DAILY_SALES" || tab === "JOB_COSTING") void refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [tab, user?.empId, user?.mustChangePassword, reloadKey]);

  useEffect(() => {
    if (!user?.empId || user.mustChangePassword) { setGoldRate(null); setGoldInfo(null); return; }
    let active = true;
    const loadGoldRate = async () => {
      try {
        const response = await apiFetch(BASE_URL + "/gold/price");
        const data = await response.json();
        if (!response.ok || data.currency !== "PHP" || !Number.isFinite(Number(data.ratePerGram)) || Number(data.ratePerGram) <= 0 || !Number.isFinite(Date.parse(data.updatedAt))) throw new Error("Gold pricing is unavailable. Enter a verified rate manually for job costing.");
        if (active) {
          setGoldRate(Number(data.ratePerGram));
          setGoldInfo({ source: data.source, updatedAt: data.updatedAt, stale: Boolean(data.stale), warning: data.warning, fxUpdatedAt: data.fxUpdatedAt });
        }
      } catch { if (active) { setGoldRate(null); setGoldInfo(null); } }
      finally { if (active) setGoldLoading(false); }
    };
    void loadGoldRate();
    const timer = window.setInterval(loadGoldRate, 5 * 60 * 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user?.empId, user?.mustChangePassword]);



  const deleteFromApi = async (resource: string, id: string, remove: () => void) => {
    setConfirmation({
      title: resource === "sales" ? `Delete invoice ${id}?` : "Delete record", message: "This action will archive the record and may affect linked records. Continue?", confirmLabel: "Delete", onConfirm: async () => {
        try {
          const response = await apiFetch(`${BASE_URL}/${resource}/${encodeURIComponent(id)}`, { method: "DELETE" });
          const data = await response.json();
          if (response.status === 202) { alert(data.message ?? "Sent to an Administrator for approval."); return; }
          if (!response.ok) throw new Error(data.error ?? "Delete failed");
          remove();
        } catch (error) { alert(error instanceof Error ? error.message : "Delete failed"); }
      }
    });
  };
  const requestConfirmation = (request: ConfirmationRequest) => setConfirmation(request);

  const signOut = async () => {
    try {
      const response = await apiFetch(`${BASE_URL}/auth/logout`, { method: "POST" });
      if (!response.ok) throw new Error((await response.json()).error ?? "Sign out could not be confirmed.");
    } catch (error) {
      alert(error instanceof Error ? `${error.message} The local session has been cleared.` : "The local session has been cleared.");
    } finally {
      setUser(null);
      setSales([]); setJobCosts([]); setInventory([]); setInquiries([]); setExpenses([]);
      setAuthReady(true);
    }
  };

  if (!authReady) return <div className="min-h-screen bg-background flex items-center justify-center text-sm text-muted-foreground">Restoring your secure session…</div>;
  if (!user) return <LoginScreen onLogin={foundUser => { setUser(foundUser); setAuthReady(true); }} />;
  if (user.mustChangePassword) return <div className="min-h-screen bg-background p-6 flex items-center justify-center"><PasswordPage base={BASE_URL} forced onChanged={setUser} onCancel={() => { void signOut(); }} /></div>;

  const inTimeline = (date: string) => {
    const [year, month] = date.slice(0, 10).split("-").map(Number);
    return year === selectedYear && month - 1 >= startMonth && month - 1 <= endMonth;
  };
  const visibleSales = sales.filter(s => isCompletedSale(s) && inTimeline(s.date));
  const salesByInvoice = new Map(visibleSales.map(s => [s.invoiceId, s]));
  const visibleJobCosts = jobCosts.filter(j => {
    const sale = salesByInvoice.get(j.invoiceId);
    return Boolean(sale && inTimeline(sale.date));
  });
  const visibleExpenses = expenses.filter(e => inTimeline(e.expDate));
  const visibleInquiries = inquiries.filter(i => inTimeline(i.date));
  const timelineLabel = startMonth === endMonth
    ? `${MONTH_NAMES[startMonth]} ${selectedYear}`
    : `${MONTH_NAMES[startMonth].slice(0, 3)}–${MONTH_NAMES[endMonth].slice(0, 3)} ${selectedYear}`;
  const goldStock = summarizeInventory(inventory, inventory).goldGrams;
  const totalRev = visibleSales.reduce((a, s) => a + s.price, 0);
  const totalCost = visibleJobCosts.reduce((a, j) => a + j.totalCost, 0);
  const totalExp = visibleExpenses.reduce((a, e) => a + e.amount, 0);
  const netProfit = totalRev - totalCost - totalExp;
  const netMargin = totalRev > 0 ? (netProfit / totalRev) * 100 : 0;
  const today = fmtDate(new Date().toISOString());

  const TAB_LABELS: Record<Tab, string> = {
    DASHBOARD: "Dashboard", DAILY_SALES: "Sales", JOB_COSTING: "Jobs",
    INVENTORY: "Inventory", INQUIRIES: "Inquiries", EXPENSES: "Expenses",
    PROFIT_ANALYSIS: "Reports", PAYROLL: "Payroll", APPROVALS: "Approvals", AUDIT_LOGS: "Audit Logs", USERS: "Users", CHANGE_PASSWORD: "Change password",
  };

  const NAV_ICONS = {
    DASHBOARD: LayoutDashboard, DAILY_SALES: DollarSign, JOB_COSTING: BriefcaseBusiness,
    EXPENSES: Receipt, PROFIT_ANALYSIS: BarChart3, PAYROLL: Wallet, INVENTORY: Package,
    INQUIRIES: MessageSquare, APPROVALS: ShieldCheck, AUDIT_LOGS: ScrollText, USERS: UserRound, CHANGE_PASSWORD: ShieldCheck,
  };
  const salesActionCount = sales.filter(sale => isSalesRecord(sale) && (sale.balance > 0 || sale.jobStatus === "Ready for Pickup")).length;
  const jobActionCount = jobCosts.filter(job => ["Pending", "Approved", "In Progress", "Ready for Pickup"].includes(job.status) && (isAdmin || job.status !== "Pending" || !job.invoiceId.startsWith("LV-"))).length;

  const renderNavItem = (destination: Tab) => {
    const Icon = NAV_ICONS[destination];
    const count = destination === "APPROVALS" && isAdmin ? pendingApprovalCount
      : destination === "DAILY_SALES" ? salesActionCount : destination === "JOB_COSTING" ? jobActionCount : 0;
    const countLabel = destination === "APPROVALS" ? "pending approvals" : "records need action";
    const label = count ? TAB_LABELS[destination] + ", " + count + " " + countLabel : TAB_LABELS[destination];
    return <Button asChild variant="ghost" key={destination}><Link to={viewHref(destination, search)} state={state} aria-current={tab === destination ? "page" : undefined} aria-label={label} title={sidebarCollapsed ? label : undefined}
      className="sidebar-nav-item">
      <Icon size={18} className="shrink-0" aria-hidden="true" />
      {!sidebarCollapsed && <span>{TAB_LABELS[destination]}</span>}
      {count > 0 && <span className="approval-nav-badge" aria-hidden="true">{count}</span>}
    </Link></Button>;
  };

  return (
    <div className="dashboard-shell bg-background text-foreground" data-collapsed={sidebarCollapsed}>
      <a className="skip-to-content" href="#main-content" onClick={event => { event.preventDefault(); mainRef.current?.focus(); }}>Skip to main content</a>
      <div className="dashboard-workspace">
        <header className="dashboard-topbar">
          <div className="flex h-full items-center gap-6 px-8">
            <span className="text-xs text-muted-foreground">{today}</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" type="button" aria-label="Open user menu" className="ml-auto flex shrink-0 items-center gap-3 text-sm">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary-text"><UserRound size={17} aria-hidden="true" /></span>
                  <span className="hidden max-w-40 truncate text-left sm:block">{user?.empName || user?.userName || "Account"}</span>
                  <ChevronDown size={14} aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="break-words">{user?.empName || user?.userName || "Account"}<span className="mt-1 block"><Badge status={user?.empRole ?? "Account"} /></span></DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setDark(d => !d)}>{dark ? <Sun size={16} /> : <Moon size={16} />}{dark ? "Light appearance" : "Dark appearance"}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTab("CHANGE_PASSWORD")}><ShieldCheck size={16} />Change password</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => { void signOut(); }}><LogOut size={16} />Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>


        <aside className="dashboard-sidebar">
          <div className="flex h-12 shrink-0 items-center gap-2 px-1">
            <BrandLogo className="h-10 w-10 shrink-0" />
            {!sidebarCollapsed && <span className="font-serif text-base font-semibold">Nilo&apos;s Goldsmith</span>}
          </div>
          <Button variant="ghost" type="button" onClick={() => setSidebarCollapsed(value => !value)} aria-expanded={!sidebarCollapsed} aria-controls="primary-navigation" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} className="sidebar-toggle">
            {sidebarCollapsed ? <PanelLeftOpen size={18} className="shrink-0" /> : <><PanelLeftClose size={18} className="shrink-0" /><span className="text-xs">Collapse sidebar</span></>}
          </Button>
          <nav id="primary-navigation" aria-label="Main navigation" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="space-y-1">
              {(["DASHBOARD", "DAILY_SALES", "JOB_COSTING", "EXPENSES", "PROFIT_ANALYSIS"] as Tab[]).filter(t => isAdmin || t !== "PROFIT_ANALYSIS").map(t => renderNavItem(t))}
            </div>
            <div className="mt-6 space-y-1 border-t border-sidebar-border pt-4" role="group" aria-label="Job resources">
              {!sidebarCollapsed && <p className="px-3 pb-2 text-xs section-label text-muted-foreground">Job resources</p>}
              {renderNavItem("INVENTORY")}
              {renderNavItem("INQUIRIES")}
            </div>
            {isAdmin && <div className="mt-auto space-y-1 border-t border-sidebar-border pt-4" role="group" aria-label="Admin Actions">
              {!sidebarCollapsed && <p className="section-label px-3 pb-2">Admin Actions</p>}
              {renderNavItem("PAYROLL")}
              {renderNavItem("APPROVALS")}
              {renderNavItem("AUDIT_LOGS")}
              {renderNavItem("USERS")}
              {!sidebarCollapsed && <p className="section-label px-3 pt-2 text-xs text-muted-foreground">Version 1.0.0</p>}
            </div>}
          </nav>
        </aside>

        <main id="main-content" ref={mainRef} tabIndex={-1} className="dashboard-main" key={tab}>
          <div className="dashboard-content">

            {tab === "DASHBOARD" && <Dashboard sales={sales} jobCosts={jobCosts} expenses={expenses} loading={dataLoading} error={dataError} isAdmin={isAdmin} goldRate={goldRate} goldStock={goldStock} goldLoading={goldLoading} goldStale={goldInfo?.stale ?? true} loadApprovals={loadDashboardApprovals} onJobs={() => setTab("JOB_COSTING")} approvalsHref={id => viewHref("APPROVALS", search, id)} onRetry={() => setReloadKey(k => k + 1)} onView={(title, record) => setViewRecord({ title, record })} />}
            {tab === "DAILY_SALES" && <DailySalesView isAdmin={isAdmin} sales={sales.filter(isSalesRecord)} jobCosts={jobCosts} onJobs={() => setTab("JOB_COSTING")} onUpdate={s => { setSales(p => p.map(item => item.invoiceId === s.invoiceId ? s : s.clientId && item.clientId === s.clientId ? { ...item, email: s.email } : item)); setReloadKey(k => k + 1); }} onDelete={id => deleteFromApi("sales", id, () => { const removed = sales.find(item => item.invoiceId === id); const linkedJob = jobCosts.find(item => item.jobCostId === removed?.jobCostId); setSales(p => p.filter(item => item.invoiceId !== id)); if (removed?.jobCostId) setJobCosts(p => p.filter(item => item.jobCostId !== removed.jobCostId)); if (linkedJob?.inquiryId) setInquiries(p => p.map(i => i.inquiryId === linkedJob.inquiryId ? { ...i, status: "Pending" } : i)); })} />}
            {tab === "JOB_COSTING" && <JobCostingView isAdmin={isAdmin} goldRate={goldRate} jobCosts={jobCosts} inquiries={inquiries} inventory={inventory} selectedInquiryId={selectedInquiryForCosting} clearSelectedInquiry={() => setSelectedInquiryForCosting(null)} onAdd={j => { setReloadKey(k => k + 1); setJobCosts(p => [j, ...p]); if (j.sale) setSales(p => [j.sale!, ...p.filter(s => s.invoiceId !== j.sale!.invoiceId)]); setInquiries(p => p.map(i => i.inquiryId === j.inquiryId ? { ...i, status: "Approved" } : i)); }} onUpdate={j => { setReloadKey(k => k + 1); setJobCosts(p => p.map(item => item.jobCostId === j.jobCostId ? j : item)); if (j.sale) setSales(p => p.map(s => s.invoiceId === j.sale!.invoiceId ? j.sale! : s)); }} onDelete={j => deleteFromApi("job-cost", j.jobCostId, () => { setJobCosts(p => p.filter(item => item.jobCostId !== j.jobCostId)); setSales(p => p.filter(s => s.invoiceId !== j.invoiceId)); setInquiries(p => p.map(i => i.inquiryId === j.inquiryId ? { ...i, status: "Pending" } : i)); })} onApprove={async j => { try { const response = await apiFetch(`${BASE_URL}/job-cost/${encodeURIComponent(j.jobCostId)}/approve`, { method: "POST" }); const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Costing could not be approved."); setReloadKey(k => k + 1); } catch (error) { alert(error instanceof Error ? error.message : "Costing could not be approved."); } }} onReady={async j => { try { const response = await apiFetch(`${BASE_URL}/job-cost/${encodeURIComponent(j.jobCostId)}/ready`, { method: "POST" }); const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Item could not be marked ready."); const reason = data.notification?.sent ? (data.notification.reason ?? "Customer notification sent.") : (data.notification?.reason ?? "Customer notification could not be sent."); alert(`Marked ready for pickup. ${reason}`); setReloadKey(k => k + 1); } catch (error) { alert(error instanceof Error ? error.message : "Item could not be marked ready."); } }} onFinish={async (j, materials) => { const response = await apiFetch(`${BASE_URL}/sales/${encodeURIComponent(j.invoiceId)}/finish`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ invoiceId: j.invoiceId, clientName: titleCase(j.clientName), materials }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Sale could not be finished."); const sale = normalizeSale(data); setSales(p => [sale, ...p.filter(item => item.invoiceId !== sale.invoiceId)]); setJobCosts(p => p.map(item => item.jobCostId === j.jobCostId ? { ...item, status: "Finished", sale } : item)); setInquiries(p => p.map(i => i.inquiryId === j.inquiryId ? { ...i, status: "Finished" } : i)); setReloadKey(k => k + 1); notify("Sale completed."); }} />}
            {tab === "INVENTORY" && <GoldInventoryView isAdmin={isAdmin} onDetailsSaved={() => setReloadKey(k => k + 1)} inventory={inventory} goldRate={goldRate} onAdd={e => { setInventory(p => [...p, e]); setReloadKey(k => k + 1); }} onUpdate={e => { setInventory(p => p.map(item => item.id === e.id ? e : item)); setReloadKey(k => k + 1); }} onDelete={id => deleteFromApi("inventory", id, () => { setInventory(p => p.filter(item => item.id !== id)); setReloadKey(k => k + 1); })} />}
            {tab === "INQUIRIES" && <InquiriesView inquiries={inquiries} onAdd={i => setInquiries(p => [i, ...p])} onUpdate={i => setInquiries(p => p.map(item => item.inquiryId === i.inquiryId ? i : item))} onDelete={id => deleteFromApi("inquiries", id, () => setInquiries(p => p.filter(item => item.inquiryId !== id)))} onStartCosting={id => { setSelectedInquiryForCosting(id); setTab("JOB_COSTING"); }} />}
            {tab === "PAYROLL" && isAdmin && dataLoading && <p role="status" className="text-sm text-muted-foreground">Loading payroll records…</p>}
            {tab === "PAYROLL" && isAdmin && dataError && <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm">Payroll records could not be loaded.<Button variant="secondary" onClick={() => setReloadKey(key => key + 1)}>Retry</Button></div>}
            {tab === "PAYROLL" && isAdmin && !dataLoading && !dataError && <PayrollView baseUrl={BASE_URL} apiFetch={apiFetch} onExpenseChange={({ expense, removedExpenseId }) => { if (expense) setExpenses(rows => [normalizeExpense(expense), ...rows.filter(row => row.expenseId !== expense.expenseId)]); else if (removedExpenseId) setExpenses(rows => rows.filter(row => row.expenseId !== removedExpenseId)); }} legacy={<ExpensesView payroll expenses={expenses.filter(entry => expenseCategory(entry.category) === "Payroll")} onAdd={e => setExpenses(p => [e, ...p])} onUpdate={e => setExpenses(p => p.map(item => item.expenseId === e.expenseId ? e : item))} onDelete={id => deleteFromApi("expenses", id, () => setExpenses(p => p.filter(item => item.expenseId !== id)))} />} />}
            {tab === "EXPENSES" && <ExpensesView expenses={expenses} onAdd={e => setExpenses(p => [e, ...p])} onUpdate={e => setExpenses(p => p.map(item => item.expenseId === e.expenseId ? e : item))} onDelete={id => deleteFromApi("expenses", id, () => setExpenses(p => p.filter(item => item.expenseId !== id)))} />}
            {tab === "PROFIT_ANALYSIS" && <ProfitAnalysisView sales={sales.filter(isCompletedSale)} jobCosts={jobCosts} expenses={expenses} onRefresh={() => setReloadKey(k => k + 1)} />}
            {tab === "APPROVALS" && isAdmin && <ApprovalQueueView key={requestId ?? "queue"} requestId={requestId} onPendingCountChange={setPendingApprovalCount} onResolved={() => setReloadKey(k => k + 1)} />}
            {tab === "AUDIT_LOGS" && isAdmin && <AuditLogsView />}
            {tab === "USERS" && isAdmin && <UsersPage base={BASE_URL} actorId={user.empId} />}
            {tab === "CHANGE_PASSWORD" && <PasswordPage base={BASE_URL} onChanged={next => { setUser(next); setTab("DASHBOARD"); notify("Password changed."); }} onCancel={() => setTab("DASHBOARD")} />}
          </div>
        </main>
      </div>
      <RecordDetails title={viewRecord?.title ?? "Record details"} record={viewRecord?.record ?? null} onClose={() => setViewRecord(null)} />
      {confirmation && <ConfirmationDialog request={confirmation} onClose={() => setConfirmation(null)} />}
    </div>
  );
}

export default function App() {
  return <ConfirmationContext.Provider value={request => {
    // The provider is kept available to nested action components; AppContent owns the visible dialog.
    void request;
  }}><BrowserRouter><AppContent /><ToastHost /></BrowserRouter></ConfirmationContext.Provider>;
}

function LoginScreen({ onLogin }: { onLogin: (user: any) => void }) {
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await apiFetch(`${BASE_URL}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userName, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to sign in");
      onLogin(data.user);
    } catch (err: any) { setError(readableError(err.message)); } finally { setBusy(false); }
  };
  return <div className="min-h-dvh bg-background flex items-center justify-center p-6">
    <form onSubmit={submit} className="w-full max-w-sm rounded-[calc(var(--spacing)*8+var(--radius-xl))] border border-border bg-card p-8 shadow-2xl">
      <BrandLogo className="mx-auto mb-4 h-14 w-14 border border-border p-1" />
      <h1 className="text-center font-serif text-2xl font-semibold text-foreground">Nilo&apos;s Goldsmith</h1>
      <p className="text-center text-sm text-muted-foreground mt-1 mb-7">Goldsmith Accounting System</p>
      <label htmlFor="login-username" className="block text-sm text-foreground mb-1">Username</label>
      <input id="login-username" name="username" spellCheck={false} autoCapitalize="none" value={userName} onChange={e => setUserName(e.target.value)} className={`${ic} mb-4`} autoComplete="username" />
      <label htmlFor="login-password" className="block text-sm text-foreground mb-1">Password</label>
      <input id="login-password" name="password" type="password" value={password} onChange={e => setPassword(e.target.value)} className={`${ic} mb-5`} autoComplete="current-password" />
      <p role="alert" className={error ? "text-sm text-danger mb-4" : "sr-only"}>{error}</p>
      <Button variant="primary" type="submit" disabled={busy} className="w-full">{busy ? "Signing in…" : "Sign in"}</Button>
    </form>
  </div>;
}
