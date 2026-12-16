import assert from "node:assert/strict";
import { test } from "node:test";
import { mayChangeExpense } from "./expense.service";

const expense = { paidByAdminUserId: 1n, createdByAdminUserId: 2n, expenseGroup: null };

test("whoever paid or logged an expense can change it", () => {
  assert.equal(mayChangeExpense(expense, { id: 1n, isSuperAdmin: false }), true);
  assert.equal(mayChangeExpense(expense, { id: 2n, isSuperAdmin: false }), true);
});

test("someone who only shares an expense can't, but a super admin can", () => {
  assert.equal(mayChangeExpense(expense, { id: 3n, isSuperAdmin: false }), false);
  assert.equal(mayChangeExpense(expense, { id: 3n, isSuperAdmin: true }), true);
});

test("whoever created the group can change the expenses in it, and the others in it can't", () => {
  const grouped = { ...expense, expenseGroup: { createdByAdminUserId: 4n } };
  assert.equal(mayChangeExpense(grouped, { id: 4n, isSuperAdmin: false }), true);
  assert.equal(mayChangeExpense(grouped, { id: 3n, isSuperAdmin: false }), false);
  assert.equal(mayChangeExpense(expense, { id: 4n, isSuperAdmin: false }), false);
});

test("an expense from before logging was recorded is the payer's", () => {
  const older = { paidByAdminUserId: 1n, createdByAdminUserId: null, expenseGroup: null };
  assert.equal(mayChangeExpense(older, { id: 1n, isSuperAdmin: false }), true);
  assert.equal(mayChangeExpense(older, { id: 3n, isSuperAdmin: false }), false);
});
