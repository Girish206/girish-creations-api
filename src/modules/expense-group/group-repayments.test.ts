import assert from "node:assert/strict";
import { test } from "node:test";
import { mayRecordRepayment } from "./expense-group.service";
import { maxPairRepaymentCents, maxRepaymentCents, planTransfers, suggestTransfers, type MemberBalance } from "./group-balances";

const balance = (adminUserId: bigint, pendingCents: number): MemberBalance => ({
  adminUserId,
  name: String(adminUserId),
  paidCents: 0,
  shareCents: 0,
  sentCents: 0,
  receivedCents: 0,
  fundPutInCents: 0,
  fundShareCents: 0,
  fundHeldCents: 0,
  fundCarriedCents: 0,
  fundKeepingCents: 0,
  pendingCents,
});

test("only whoever gets the money, or a super admin, can mark a repayment", () => {
  const receiver = 2n;
  assert.equal(mayRecordRepayment(receiver, { id: 2n, isSuperAdmin: false }), true);
  assert.equal(mayRecordRepayment(receiver, { id: 1n, isSuperAdmin: false }), false);
  assert.equal(mayRecordRepayment(receiver, { id: 3n, isSuperAdmin: false }), false);
  assert.equal(mayRecordRepayment(receiver, { id: 3n, isSuperAdmin: true }), true);
});

// Deeksha paid 2,000, Girish 1,000 and Kiran 400 for four people at 850 each.
const DEEKSHA = 1n;
const GIRISH = 2n;
const KIRAN = 3n;
const MAHESH = 4n;
const person = (adminUserId: bigint, paidCents: number, shareCents: number): MemberBalance => ({
  adminUserId,
  name: String(adminUserId),
  paidCents,
  shareCents,
  sentCents: 0,
  receivedCents: 0,
  fundPutInCents: 0,
  fundShareCents: 0,
  fundHeldCents: 0,
  fundCarriedCents: 0,
  fundKeepingCents: 0,
  pendingCents: paidCents - shareCents,
});
const trip = () => [
  person(DEEKSHA, 200000, 85000),
  person(GIRISH, 100000, 85000),
  person(KIRAN, 40000, 85000),
  person(MAHESH, 0, 85000),
];
const repay = (balances: MemberBalance[], from: bigint, to: bigint, cents: number) =>
  balances.map((balance) => {
    if (balance.adminUserId === from) {
      return { ...balance, sentCents: balance.sentCents + cents, pendingCents: balance.pendingCents + cents };
    }
    if (balance.adminUserId === to) {
      return { ...balance, receivedCents: balance.receivedCents + cents, pendingCents: balance.pendingCents - cents };
    }
    return balance;
  });
const rows = (balances: MemberBalance[]) =>
  suggestTransfers(balances).map((row) => [row.fromAdminUserId, row.toAdminUserId, row.amountCents]);

test("one person is cleared, then what's left goes to the next", () => {
  assert.deepEqual(rows(trip()), [
    [MAHESH, DEEKSHA, 85000],
    [KIRAN, DEEKSHA, 30000],
    [KIRAN, GIRISH, 15000],
  ]);
});

test("a part payment only lowers its own row, down to everyone being settled", () => {
  let balances = repay(trip(), MAHESH, DEEKSHA, 50000);
  assert.deepEqual(rows(balances), [
    [MAHESH, DEEKSHA, 35000],
    [KIRAN, DEEKSHA, 30000],
    [KIRAN, GIRISH, 15000],
  ]);
  balances = repay(balances, MAHESH, DEEKSHA, 35000);
  assert.deepEqual(rows(balances), [
    [KIRAN, DEEKSHA, 30000],
    [KIRAN, GIRISH, 15000],
  ]);
  balances = repay(balances, KIRAN, DEEKSHA, 30000);
  assert.deepEqual(rows(balances), [[KIRAN, GIRISH, 15000]]);
  balances = repay(balances, KIRAN, GIRISH, 10000);
  assert.deepEqual(rows(balances), [[KIRAN, GIRISH, 5000]]);
  assert.deepEqual(rows(repay(balances, KIRAN, GIRISH, 5000)), []);
});

test("the rows stay the same whatever order people pay in", () => {
  assert.deepEqual(rows(repay(trip(), KIRAN, GIRISH, 10000)), [
    [MAHESH, DEEKSHA, 85000],
    [KIRAN, DEEKSHA, 30000],
    [KIRAN, GIRISH, 5000],
  ]);
  assert.deepEqual(rows(repay(trip(), KIRAN, DEEKSHA, 20000)), [
    [MAHESH, DEEKSHA, 85000],
    [KIRAN, DEEKSHA, 10000],
    [KIRAN, GIRISH, 15000],
  ]);
});

test("people owing the same are put in the same order every time", () => {
  const even = [person(9n, 90000, 30000), person(5n, 0, 30000), person(2n, 0, 30000)];
  assert.deepEqual(rows(even), [
    [2n, 9n, 30000],
    [5n, 9n, 30000],
  ]);
  assert.deepEqual(rows([...even].reverse()), rows(even));
});

test("a repayment can't go beyond its row, or between people with no row", () => {
  assert.equal(maxRepaymentCents(trip(), KIRAN, DEEKSHA), 30000);
  assert.equal(maxRepaymentCents(repay(trip(), KIRAN, DEEKSHA, 10000), KIRAN, DEEKSHA), 20000);
  assert.equal(maxRepaymentCents(trip(), MAHESH, GIRISH), 0);
});

test("a payer with two rows can repay each of them up to its amount", () => {
  const balances = [balance(1n, -500), balance(2n, 300), balance(3n, 200)];
  assert.equal(maxRepaymentCents(balances, 1n, 2n), 300);
  assert.equal(maxRepaymentCents(balances, 1n, 3n), 200);
});

test("nothing can be repaid the wrong way round, or by someone with no balance", () => {
  const balances = [balance(1n, -500), balance(2n, 500)];
  assert.equal(maxRepaymentCents(balances, 2n, 1n), 0);
  assert.equal(maxRepaymentCents(balances, 9n, 2n), 0);
});

// A fund trip: Deeksha keeps the fund, so everyone settles with her, never
// with each other.
test("with a fund, everyone pays or is paid by whoever keeps it", () => {
  const balances = [balance(DEEKSHA, -30000), balance(GIRISH, 50000), balance(KIRAN, -40000), balance(MAHESH, 20000)];
  const fundRows = (list: MemberBalance[]) =>
    suggestTransfers(list, DEEKSHA).map((row) => [row.fromAdminUserId, row.toAdminUserId, row.amountCents]);
  // What comes in to her first, then what she pays out.
  assert.deepEqual(fundRows(balances), [
    [KIRAN, DEEKSHA, 40000],
    [DEEKSHA, GIRISH, 50000],
    [DEEKSHA, MAHESH, 20000],
  ]);
  assert.equal(maxRepaymentCents(balances, KIRAN, DEEKSHA, DEEKSHA), 40000);
  assert.equal(maxRepaymentCents(balances, KIRAN, GIRISH, DEEKSHA), 0);
  // A part payment only lowers that person's row.
  assert.deepEqual(fundRows(repay(balances, KIRAN, DEEKSHA, 10000)), [
    [KIRAN, DEEKSHA, 30000],
    [DEEKSHA, GIRISH, 50000],
    [DEEKSHA, MAHESH, 20000],
  ]);
});

test("a payer can pay anyone still owed, up to all they owe; the extra is passed on", () => {
  // 1 owes 500, 2 owes 200; 3 is owed 300, 4 is owed 400.
  const balances = [balance(1n, -500), balance(2n, -200), balance(3n, 300), balance(4n, 400)];
  assert.equal(maxPairRepaymentCents(balances, 1n, 4n), 500);
  assert.equal(maxPairRepaymentCents(balances, 2n, 3n), 200);
  assert.equal(maxPairRepaymentCents(balances, 1n, 3n), 500);
  // The wrong way round, two people who both owe, or the same person: nothing.
  assert.equal(maxPairRepaymentCents(balances, 3n, 1n), 0);
  assert.equal(maxPairRepaymentCents(balances, 1n, 2n), 0);
  assert.equal(maxPairRepaymentCents(balances, 1n, 1n), 0);
  assert.equal(maxPairRepaymentCents(balances, 9n, 3n), 0);
});

test("a changed row goes in full to its new receiver, who passes on what's over", () => {
  // 1 owes 1000 and 4 owes 500; 2 is owed 1000 and 3 is owed 500.
  // Suggested: 1→2 1000, 4→3 500. Changing 1→2 to go to 3 instead:
  const balances = [balance(1n, -1000), balance(2n, 1000), balance(3n, 500), balance(4n, -500)];
  const reroutes = [{ fromAdminUserId: 1n, insteadOfAdminUserId: 2n, toAdminUserId: 3n }];
  const plan = planTransfers(balances, null, reroutes);
  assert.deepEqual(
    plan.map((t) => [t.fromAdminUserId, t.toAdminUserId, t.amountCents]),
    [
      [1n, 3n, 1000],
      [4n, 3n, 500],
      [3n, 2n, 1000],
    ],
  );
  assert.equal(plan[0].insteadOfAdminUserId, 2n);
  assert.equal(plan[2].passOn, true);
  assert.equal(maxRepaymentCents(balances, 3n, 2n, null, reroutes), 1000);
  // In the end everyone gets exactly what they're owed.
  const net = new Map<bigint, number>();
  for (const t of plan) {
    net.set(t.toAdminUserId, (net.get(t.toAdminUserId) ?? 0) + t.amountCents);
    net.set(t.fromAdminUserId, (net.get(t.fromAdminUserId) ?? 0) - t.amountCents);
  }
  for (const b of balances) assert.equal(net.get(b.adminUserId) ?? 0, b.pendingCents);
});

test("with no saved changes, or stale ones, the plan is the suggestion", () => {
  const balances = [balance(1n, -500), balance(2n, 300), balance(3n, 200)];
  assert.deepEqual(planTransfers(balances), suggestTransfers(balances));
  assert.deepEqual(
    planTransfers(balances, null, [{ fromAdminUserId: 9n, insteadOfAdminUserId: 2n, toAdminUserId: 3n }]),
    suggestTransfers(balances),
  );
});
