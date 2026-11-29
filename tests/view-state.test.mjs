import assert from "node:assert/strict";
import test from "node:test";
import { readViewParam } from "../src/app/viewState.ts";

test("restores filters and pagination from a shared view URL", () => {
  const params = new URLSearchParams({
    jobStatus: "all",
    jobPage: "3",
    jobMissingCosts: "true",
    expenseCategories: JSON.stringify(["Supplies", "Office & Admin"]),
  });
  assert.equal(readViewParam(params, "jobStatus", "pending"), "all");
  assert.equal(readViewParam(params, "jobPage", 1), 3);
  assert.equal(readViewParam(params, "jobMissingCosts", false), true);
  assert.deepEqual(readViewParam(params, "expenseCategories", []), ["Supplies", "Office & Admin"]);
});

test("invalid query parameters fall back to supported values", () => {
  const params = new URLSearchParams({
    jobPage: "-10",
    jobSize: "500",
    jobType: "Mystery",
    expenseCategories: '[1,"Supplies"]',
    jobMissingCosts: "{",
  });
  assert.equal(readViewParam(params, "jobPage", 1), 1);
  assert.equal(readViewParam(params, "jobSize", 25, value => [10, 25, 50].includes(value)), 25);
  assert.equal(readViewParam(params, "jobType", "all", value => ["all", "Repair"].includes(value)), "all");
  assert.deepEqual(readViewParam(params, "expenseCategories", []), []);
  assert.equal(readViewParam(params, "jobMissingCosts", false), false);
});
