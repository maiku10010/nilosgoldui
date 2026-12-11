import assert from "node:assert/strict";
import test from "node:test";
import { approvalChanges, approvalContext, approvalFieldLabel, approvalValue } from "../src/approvalDiff.ts";

test("shows the customer, order, invoice totals and related records from a sale snapshot", () => {
  const context = approvalContext("SALE", "2026-1-2", {
    client: { clientName: "Mia Santos", contactNum: "09123456789" },
    job: { jobCostId: "JOB-15", itemName: "Gold ring", status: "IN_PROGRESS" },
    serviceType: "Custom", description: "Resize to fit", price: "4500",
    payments: [{ amount: "500.25" }, { amount: "1000.25" }],
  });
  assert.equal(context.subject, "Mia Santos · Gold ring");
  assert.equal(context.primaryId, "2026-01-02");
  assert.equal(context.description, "Resize to fit");
  assert.deepEqual(Object.fromEntries(context.summary.map(field => [field.label, field.value])), {
    Service: "Custom", Total: "₱4,500.00", Paid: "₱1,500.50", Balance: "₱2,999.50", "Job status": "In progress",
  });
  assert.deepEqual(context.more, [{ label: "Phone", value: "09123456789" }, { label: "Job ID", value: "JOB-15" }]);
});

test("uses the saved inquiry for job requests and handles older requests with missing details", () => {
  const job = approvalContext("JOB_COST", "JOB-2", {
    serviceType: "Repair", itemName: "Bracelet", inquiry: { customerName: "Mia Santos", details: "Replace clasp" },
  });
  assert.equal(job.subject, "Mia Santos · Bracelet");
  assert.equal(job.description, "Replace clasp");
  assert.equal(approvalContext("INQUIRY", "INQ-1", { customerName: "Mia Santos" }).subject, "Mia Santos");
  assert.equal(approvalContext("EXPENSE", "EXP-1", { category: "Rent", amount: 0 }).summary[0].value, "₱0.00");
  assert.equal(approvalContext("INVENTORY", "INV-1", { itemName: "Gold chain" }).subject, "Gold chain");
  assert.equal(approvalContext("CLIENT", "C-1", { clientName: "Mia Santos" }).subject, "Mia Santos");
  const legacy = approvalContext("SALE", "INV-2", null);
  assert.equal(legacy.subject, "Sale");
  assert.deepEqual(legacy.summary, []);
});

test("compares payment edits with the actual saved total and treats equivalent money values as unchanged", () => {
  const before = { price: "4500.00", payments: [{ amount: "1000" }, { amount: "500.50" }] };
  assert.deepEqual(approvalChanges(before, { price: 4500, payment: 1500.5 }), []);
  assert.deepEqual(approvalChanges(before, { payment: 1600 }), [
    { key: "payment", label: "Payment", initialValue: 1500.5, editedValue: 1600 },
  ]);
});

test("turns database keys into readable field labels", () => {
  assert.equal(approvalFieldLabel("quotedPrice"), "Quoted Price");
  assert.equal(approvalFieldLabel("isFullyPaid"), "Fully Paid");
  assert.equal(approvalFieldLabel("service_type"), "Service Type");
});

test("returns only requested fields whose values changed", () => {
  assert.deepEqual(
    approvalChanges(
      { details: "Test", quotedPrice: 5000, isFullyPaid: false, untouched: "keep" },
      { details: "Test Edit", quotedPrice: 5000, isFullyPaid: true },
    ),
    [
      { key: "details", label: "Details", initialValue: "Test", editedValue: "Test Edit" },
      { key: "isFullyPaid", label: "Fully Paid", initialValue: false, editedValue: true },
    ],
  );
});

test("treats empty and not-set values as unchanged", () => {
  assert.deepEqual(approvalChanges({ email: null }, { email: "Not set", contact: null }), []);
});

test("reads sale client before-values from the included client snapshot", () => {
  const changes = approvalChanges(
    { invoiceId: "SALE-1", client: { clientName: "Mia Santos", contactNum: "09123456789", email: "mia@example.com" } },
    { clientName: "Mia Cruz", contactNum: "09987654321", email: "mia@example.com" },
  );
  assert.deepEqual(changes.map(({ key, initialValue }) => [key, initialValue]), [
    ["clientName", "Mia Santos"],
    ["contactNum", "09123456789"],
  ]);
});

test("formats approval values for people instead of dumping JSON", () => {
  assert.equal(approvalValue("Test"), "Test");
  assert.equal(approvalValue(false), "No");
  assert.equal(approvalValue(null), "—");
  assert.equal(approvalValue(undefined), "—");
  assert.equal(approvalValue(["Gold", "Silver"]), "Gold, Silver");
  assert.equal(approvalValue(6105, "quotedPrice"), "₱6,105.00");
  assert.equal(approvalValue("6100", "quotedPrice"), "₱6,100.00");
  assert.equal(approvalValue("2026-10-10T00:00:00.000Z", "expDate"), "Oct 10, 2026");
});
