import { formatInvoiceNumber } from "./invoiceNumber.ts";
import { recordDay, recordDayLabel } from "./recordDay.ts";
import { roundTwo } from "./rounding.ts";

export type ApprovalChange = {
  key: string;
  label: string;
  initialValue: unknown;
  editedValue: unknown;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const snapshot = (value: unknown) => isPlainObject(value) ? value : {};
const hasValue = (value: unknown) => value !== null && value !== undefined && value !== "" && value !== "Not set";

function paidAmount(sale: Record<string, unknown>) {
  if (hasValue(sale.payment)) return Number(sale.payment);
  if (Array.isArray(sale.payments)) {
    return roundTwo(sale.payments.reduce((total, entry) => total + Number(snapshot(entry).amount ?? 0), 0));
  }
}

type DetailField = [label: string, value: unknown, format?: string];
const detailFields = (fields: DetailField[]) => fields
  .filter(([, value]) => hasValue(value))
  .map(([label, value, format]) => ({ label, value: approvalValue(value, format) }));

export function approvalContext(entity: string, entityId: string, beforeData: unknown) {
  const before = snapshot(beforeData);
  const sale = entity === "SALE" ? before : snapshot(before.sales);
  const job = entity === "JOB_COST" ? before : snapshot(before.job ?? before.jobCost);
  const inquiry = entity === "INQUIRY" ? before : snapshot(before.inquiry ?? job.inquiry);
  const client = entity === "CLIENT" ? before : snapshot(before.client ?? sale.client);
  const customer = client.clientName ?? before.clientName ?? inquiry.customerName;
  const item = job.itemName ?? before.itemName;
  const description = sale.description ?? inquiry.details ?? before.description;
  const type = ({
    SALE: "Sale", JOB_COST: "Job costing", INQUIRY: "Inquiry",
    EXPENSE: "Expense", INVENTORY: "Inventory movement", CLIENT: "Customer",
  } as Record<string, string>)[entity] ?? approvalFieldLabel(entity.toLowerCase());
  const primaryId = entity === "SALE" ? formatInvoiceNumber(entityId) : entityId;
  const subject = [customer, item].filter(hasValue).join(" · ")
    || String((entity === "EXPENSE" ? before.category : undefined) || type);
  const paid = paidAmount(sale);
  const balance = hasValue(sale.price) && paid !== undefined ? Math.max(0, roundTwo(Number(sale.price) - paid)) : undefined;
  const summary: DetailField[] = [
    ["Service", sale.serviceType ?? job.serviceType ?? (entity === "INQUIRY" ? before.category : undefined)],
    [sale.priceConfirmed === false ? "Estimated total" : "Total", sale.price, "price"],
    ["Paid", paid, "payment"],
    [sale.priceConfirmed === false ? "Estimated balance" : "Balance", balance, "amount"],
    ["Quote", inquiry.quotedPrice, "quotedPrice"],
    ["Invoice status", sale.status, "status"],
    ["Job status", job.status ?? sale.jobStatus, "status"],
    ["Inquiry status", entity === "INQUIRY" ? before.status : undefined, "status"],
    ["Amount", entity === "EXPENSE" ? before.amount : undefined, "amount"],
    ["Category", entity === "INVENTORY" ? before.category : undefined, "status"],
    ["Unit", before.unit],
    ["Sale date", sale.salesDate, "salesDate"],
    ["Job date", job.jobDate, "jobDate"],
    ["Due date", job.deadline ?? job.deliveryDate, "deadline"],
    ["Inquiry date", inquiry.inqDate, "inqDate"],
    ["Expense date", before.expDate, "expDate"],
    ["Movement date", entity === "INVENTORY" ? before.updatedAt : undefined, "updatedAt"],
  ];
  const more: DetailField[] = [
    ["Phone", client.contactNum ?? inquiry.contactInfo],
    ["Email", client.email ?? inquiry.email],
    ["Invoice", entity !== "SALE" ? sale.invoiceId : undefined, "invoiceId"],
    ["Job ID", entity !== "JOB_COST" ? job.jobCostId ?? before.jobCostId : undefined],
    ["Inquiry ID", entity !== "INQUIRY" ? inquiry.inquiryId ?? job.inquiryId : undefined],
    ["Customer ID", entity !== "CLIENT" ? client.clientId ?? before.clientId : undefined],
    ["Order reference", before.universalReferenceId ?? job.universalReferenceId],
    ["Assigned staff ID", job.empId ?? sale.empId],
    ["Inquiry fully paid", inquiry.isFullyPaid],
    ["Gold karat", job.goldKarat ?? before.goldKarat],
    ["Customer gold", job.customerGold],
    ["Gold used (g)", job.goldUsed],
    ["Gold scrap (g)", job.goldScrap],
    ["Gold cost per gram", job.goldCostPerG, "price"],
    ["Gold commission rate", job.commissionGoldRate, "price"],
    ["Stone cost", job.stoneCost, "stoneCost"],
    ["Labor cost", job.laborCost, "laborCost"],
    ["Labor charge", job.laborCharge, "laborCharge"],
    ["Other cost", job.otherCost, "otherCost"],
    ["Quantity in", before.quantityIn],
    ["Quantity out", before.quantityOut],
    ["Quantity lost", before.quantityLoss],
    ["Unit price", before.unitPrice, "unitPrice"],
  ];
  return {
    subject, type, primaryId,
    description: hasValue(description) && description !== item ? String(description) : "",
    summary: detailFields(summary),
    more: detailFields(more),
  };
}

const valuesMatch = (left: unknown, right: unknown): boolean => {
  if (!hasValue(left) && !hasValue(right)) return true;
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, index) => valuesMatch(value, right[index]));
  }
  if (isPlainObject(left) && isPlainObject(right)) {
    const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
    return [...keys].every(key => valuesMatch(left[key], right[key]));
  }
  return false;
};

export const approvalFieldLabel = (key: string): string => {
  if (["empId", "staffId", "employeeId"].includes(key)) return "Staff";
  if (key === "serviceType") return "Service type";
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/^is\s+/i, "")
    .trim();
  return words.replace(/\b\w/g, character => character.toUpperCase());
};

export const approvalChanges = (
  current: unknown,
  requested: unknown,
): ApprovalChange[] => {
  const currentValues = isPlainObject(current) ? current : {};
  const requestedValues = isPlainObject(requested) ? requested : {};
  const currentClient = isPlainObject(currentValues.client) ? currentValues.client : {};
  const salesClient = isPlainObject(currentValues.sales) && isPlainObject(currentValues.sales.client) ? currentValues.sales.client : {};
  const currentInquiry = isPlainObject(currentValues.inquiry) ? currentValues.inquiry : {};
  const relatedValues: Record<string, unknown> = {
    clientName: currentClient.clientName ?? salesClient.clientName ?? currentInquiry.customerName,
    contactNum: currentClient.contactNum ?? salesClient.contactNum,
    contactInfo: currentClient.contactNum ?? salesClient.contactNum,
    email: currentClient.email ?? salesClient.email,
    payment: paidAmount(currentValues),
    sellingPrice: snapshot(currentValues.sales).price,
    jobStatus: snapshot(currentValues.job).status,
    deliveryDate: currentValues.deadline,
    date: currentValues.salesDate ?? currentValues.inqDate ?? currentValues.expDate ?? currentValues.updatedAt,
    goldIn: currentValues.quantityIn,
    goldOut: currentValues.quantityOut,
    scraps: currentValues.quantityLoss,
  };

  return Object.entries(requestedValues)
    .filter(([key, editedValue]) => {
      const initialValue = currentValues[key] ?? relatedValues[key];
      if (moneyFields.test(key) && hasValue(initialValue) && hasValue(editedValue)) {
        return Number(initialValue) !== Number(editedValue);
      }
      return !valuesMatch(initialValue, editedValue);
    })
    .map(([key, editedValue]) => ({
      key,
      label: approvalFieldLabel(key),
      initialValue: currentValues[key] ?? relatedValues[key],
      editedValue,
    }));
};

const moneyFields = /(?:price|cost|amount|payment|charge)$/i;
const dateFields = /(?:date|deadline|updatedAt)$/i;

export const approvalValue = (value: unknown, key = ""): string => {
  if (value === null || value === undefined || value === "" || value === "Not set") return "—";
  if (typeof value === "string") {
    if (key === "invoiceId") return formatInvoiceNumber(value);
    if (key === "status" || key === "jobStatus") return value.replaceAll("_", " ").toLowerCase().replace(/^./, char => char.toUpperCase());
    if (dateFields.test(key)) {
      const day = recordDay(value);
      if (day) return recordDayLabel(day);
    }
    if (moneyFields.test(key) && /^-?\d+(?:\.\d+)?$/.test(value.trim())) {
      return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value));
    }
    return value;
  }
  if (typeof value === "number" && moneyFields.test(key)) return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.length ? value.map(entry => approvalValue(entry, key)).join(", ") : "None";
  if (isPlainObject(value)) {
    const entries = Object.entries(value);
    return entries.length
      ? entries.map(([entryKey, entry]) => `${approvalFieldLabel(entryKey)}: ${approvalValue(entry, entryKey)}`).join("; ")
      : "None";
  }
  return String(value);
};
