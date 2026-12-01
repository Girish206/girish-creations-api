import { test } from "node:test";
import assert from "node:assert/strict";
import { monthOf, nameForMonth, nextMonthWindow } from "./monthly-group";

test("a month runs from the 1st to its last day", () => {
  assert.deepEqual(monthOf("2026-12-15"), { startDate: "2026-12-01", endDate: "2026-12-31" });
  assert.deepEqual(monthOf("2028-02-03"), { startDate: "2028-02-01", endDate: "2028-02-29" });
});

test("a plain name gets the month added", () => {
  assert.equal(nameForMonth("Flat", "2026-12-01"), "Flat · Dec 2026");
});

test("the month in a name is swapped, keeping its style", () => {
  assert.equal(nameForMonth("Flat · Dec 2026", "2027-01-01"), "Flat · Jan 2027");
  assert.equal(nameForMonth("Flat November 2026", "2026-12-01"), "Flat December 2026");
});

test("next month rolls over the year", () => {
  assert.deepEqual(nextMonthWindow("Home · Dec 2026", "2026-12-01"), {
    name: "Home · Jan 2027",
    startDate: "2027-01-01",
    endDate: "2027-01-31",
  });
});
