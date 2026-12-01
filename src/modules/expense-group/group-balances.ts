import { toCents } from "../../utils/money";
import { isSharedFund, type FundSplitRow } from "../savings-goal/fund-split";

export interface PersonRef {
  id: bigint;
  name: string | null;
  email: string | null;
}

export interface GroupExpenseRow {
  amount: string;
  paidBy: PersonRef;
  // Spent from a savings goal. A shared fund's expenses are settled through
  // the fund, so they count in the group's total but not its balances.
  savingsGoal?: { kind: string | null } | null;
  splitParticipants: { shareAmount: string; adminUser: PersonRef }[];
}

export interface GroupSettlementRow {
  amount: string;
  fromAdminUser: PersonRef;
  toAdminUser: PersonRef;
}

export interface MemberBalance {
  adminUserId: bigint;
  name: string;
  // What they paid out of pocket for the group's expenses.
  paidCents: number;
  // Their fair share: split portions, plus unsplit expenses they paid.
  shareCents: number;
  sentCents: number;
  receivedCents: number;
  // Groups linked to a shared fund: what they put into the fund, their part
  // of what was paid from it, and (for whoever keeps the fund) the money left
  // in it that they hold — negative when the fund was overspent.
  fundPutInCents: number;
  fundShareCents: number;
  fundHeldCents: number;
  // When the fund's money is kept for the next trip: what of theirs is carried
  // over (put in less their share, when that's more than nothing), and for the
  // keeper, all that's carried over, which ends up with them.
  fundCarriedCents: number;
  fundKeepingCents: number;
  // > 0: others still owe them this much. < 0: they still owe this much.
  pendingCents: number;
}

// A trip's shared fund, settled together with the trip: each person's fund
// split, and who keeps the fund's money.
export interface GroupFund {
  holder: PersonRef;
  split: FundSplitRow[];
  // Set when some of the fund's money is kept for the next trip: who keeps it,
  // and whose leftover is carried over (everyone else is paid back).
  keeper?: PersonRef | null;
  carryIds?: bigint[];
}

// Where someone stands from the money alone, before any repayments.
export const owedFromMoney = (balance: MemberBalance) =>
  balance.paidCents -
  balance.shareCents +
  balance.fundPutInCents -
  balance.fundShareCents -
  balance.fundHeldCents -
  balance.fundCarriedCents +
  balance.fundKeepingCents;

export interface SuggestedTransfer {
  fromAdminUserId: bigint;
  fromName: string;
  toAdminUserId: bigint;
  toName: string;
  amountCents: number;
}

// Who pays whom: the first person owing clears the first person owed, and what's
// left of either moves on to the next. The order comes from the expenses alone,
// not from what's still pending, so a part payment only lowers its own row and
// nobody is moved on to paying someone else. Only changing an expense can change
// the pairs. The settle-up screen does the same (groupSettlement.ts on the client).
// With a shared fund, everyone settles with whoever keeps the fund instead: they
// hold the money, so they pay back what each person is owed and collect from
// each person who owes, and nobody pays anyone else. What comes in to them is
// listed first (biggest first), then what they pay out (biggest first).
export function suggestTransfers(balances: MemberBalance[], fundHolderId: bigint | null = null): SuggestedTransfer[] {
  const holder = fundHolderId === null ? undefined : balances.find((b) => b.adminUserId === fundHolderId);
  if (holder) {
    return balances
      .filter((balance) => balance !== holder && balance.pendingCents !== 0)
      .sort((a, b) => Math.sign(a.pendingCents) - Math.sign(b.pendingCents) || Math.abs(b.pendingCents) - Math.abs(a.pendingCents))
      .map((balance) => {
        const owes = balance.pendingCents < 0;
        const [from, to] = owes ? [balance, holder] : [holder, balance];
        return {
          fromAdminUserId: from.adminUserId,
          fromName: from.name,
          toAdminUserId: to.adminUserId,
          toName: to.name,
          amountCents: Math.abs(balance.pendingCents),
        };
      });
  }
  const fromExpenses = owedFromMoney;
  const byId = (a: MemberBalance, b: MemberBalance) =>
    a.adminUserId < b.adminUserId ? -1 : a.adminUserId > b.adminUserId ? 1 : 0;
  const creditors = balances
    .filter((balance) => balance.pendingCents > 0)
    .sort((a, b) => fromExpenses(b) - fromExpenses(a) || byId(a, b))
    .map((balance) => ({ ...balance, left: balance.pendingCents }));
  const debtors = balances
    .filter((balance) => balance.pendingCents < 0)
    .sort((a, b) => fromExpenses(a) - fromExpenses(b) || byId(a, b))
    .map((balance) => ({ ...balance, left: -balance.pendingCents }));

  const transfers: SuggestedTransfer[] = [];
  let c = 0;
  let d = 0;
  while (c < creditors.length && d < debtors.length) {
    const amountCents = Math.min(creditors[c].left, debtors[d].left);
    transfers.push({
      fromAdminUserId: debtors[d].adminUserId,
      fromName: debtors[d].name,
      toAdminUserId: creditors[c].adminUserId,
      toName: creditors[c].name,
      amountCents,
    });
    creditors[c].left -= amountCents;
    debtors[d].left -= amountCents;
    if (creditors[c].left === 0) c++;
    if (debtors[d].left === 0) d++;
  }
  return transfers;
}

// A saved change to who gets paid: what `fromAdminUserId` was to pay
// `insteadOfAdminUserId` (a suggested row) goes to `toAdminUserId`.
export interface SettleReroute {
  fromAdminUserId: bigint;
  insteadOfAdminUserId: bigint;
  toAdminUserId: bigint;
}

export interface PlannedTransfer extends SuggestedTransfer {
  // Set on a row whose receiver was changed: who it was going to.
  insteadOfAdminUserId?: bigint;
  insteadOfName?: string;
  // Set on a row that passes on what someone got over what they're owed.
  passOn?: boolean;
}

// Who pays whom once the saved changes are applied. A changed row goes, in
// full, to its new receiver; every other row stays as suggested. Then whoever
// that leaves with more than they're owed pays the extra on to whoever is
// still short, as a row at the end (or added to a row they already have to
// that person). So in the end everyone gets exactly what they're owed. With no
// changes it's just suggestTransfers. The app does the
// same (groupSettlement.ts).
export function planTransfers(
  balances: MemberBalance[],
  fundHolderId: bigint | null = null,
  reroutes: SettleReroute[] = [],
): PlannedTransfer[] {
  const base = suggestTransfers(balances, fundHolderId);
  const nameOf = new Map(balances.map((balance) => [balance.adminUserId, balance.name]));
  const rows = new Map<string, PlannedTransfer>();
  let changed = false;
  for (const transfer of base) {
    const reroute = reroutes.find(
      (r) =>
        r.fromAdminUserId === transfer.fromAdminUserId &&
        r.insteadOfAdminUserId === transfer.toAdminUserId &&
        r.toAdminUserId !== transfer.fromAdminUserId &&
        nameOf.has(r.toAdminUserId),
    );
    const toId = reroute ? reroute.toAdminUserId : transfer.toAdminUserId;
    const key = `${transfer.fromAdminUserId}-${toId}`;
    let row = rows.get(key);
    if (row) {
      row.amountCents += transfer.amountCents;
    } else {
      row = { ...transfer, toAdminUserId: toId, toName: nameOf.get(toId) ?? transfer.toName };
      rows.set(key, row);
    }
    if (reroute) {
      changed = true;
      row.insteadOfAdminUserId ??= transfer.toAdminUserId;
      row.insteadOfName ??= transfer.toName;
    }
  }
  if (!changed) return base;

  // What each person still has to get (+) or pay (-) after the rows above.
  const left = new Map(balances.map((balance) => [balance.adminUserId, balance.pendingCents]));
  for (const row of rows.values()) {
    left.set(row.toAdminUserId, (left.get(row.toAdminUserId) ?? 0) - row.amountCents);
    left.set(row.fromAdminUserId, (left.get(row.fromAdminUserId) ?? 0) + row.amountCents);
  }
  const rest = balances.map((balance) => ({ ...balance, pendingCents: left.get(balance.adminUserId) ?? 0 }));
  for (const extra of suggestTransfers(rest, fundHolderId)) {
    const key = `${extra.fromAdminUserId}-${extra.toAdminUserId}`;
    const row = rows.get(key);
    if (row) row.amountCents += extra.amountCents;
    else rows.set(key, { ...extra, passOn: true });
  }
  return [...rows.values()];
}

// The most one person can repay another in a group: what's left on their row
// (with any saved changes to who gets paid). Anything else would change who
// the others pay.
export function maxRepaymentCents(
  balances: MemberBalance[],
  fromId: bigint,
  toId: bigint,
  fundHolderId: bigint | null = null,
  reroutes: SettleReroute[] = [],
) {
  const row = planTransfers(balances, fundHolderId, reroutes).find(
    (transfer) => transfer.fromAdminUserId === fromId && transfer.toAdminUserId === toId,
  );
  return row?.amountCents ?? 0;
}

// The most someone can pay a receiver they pick themselves, instead of the
// suggested one: anything they still owe in all, to anyone still owed. Whatever
// is over what the receiver is owed, the receiver then owes and pays on to
// whoever is still short, so in the end nobody gets more than they're owed.
export function maxPairRepaymentCents(balances: MemberBalance[], fromId: bigint, toId: bigint) {
  if (fromId === toId) return 0;
  const from = balances.find((balance) => balance.adminUserId === fromId);
  const to = balances.find((balance) => balance.adminUserId === toId);
  if (!from || !to || from.pendingCents >= 0 || to.pendingCents <= 0) return 0;
  return -from.pendingCents;
}

// Worked out here rather than in the browser because expenses are private:
// each member only receives the ones they're part of, so a client-side sum
// would differ per person and could suggest the wrong repayments.
// With a linked fund, its money is netted in: put in counts like paying, a
// share of fund spending like any share, and whoever keeps the fund owes the
// group what's left in it (or is owed what it was overspent by).
export function summarizeGroup(
  expenses: GroupExpenseRow[],
  settlements: GroupSettlementRow[],
  fund: GroupFund | null = null,
) {
  const byId = new Map<bigint, MemberBalance>();
  const entry = (person: PersonRef) => {
    let balance = byId.get(person.id);
    if (!balance) {
      balance = {
        adminUserId: person.id,
        name: person.name || person.email || "Unknown member",
        paidCents: 0,
        shareCents: 0,
        sentCents: 0,
        receivedCents: 0,
        fundPutInCents: 0,
        fundShareCents: 0,
        fundHeldCents: 0,
        fundCarriedCents: 0,
        fundKeepingCents: 0,
        pendingCents: 0,
      };
      byId.set(person.id, balance);
    }
    return balance;
  };

  let totalCents = 0;
  for (const expense of expenses) {
    const amountCents = toCents(expense.amount);
    totalCents += amountCents;
    if (isSharedFund(expense.savingsGoal)) continue;
    entry(expense.paidBy).paidCents += amountCents;
    if (expense.splitParticipants.length > 0) {
      for (const participant of expense.splitParticipants) {
        entry(participant.adminUser).shareCents += toCents(participant.shareAmount);
      }
    } else {
      entry(expense.paidBy).shareCents += amountCents;
    }
  }

  if (fund) {
    for (const row of fund.split) {
      const balance = entry({ id: row.adminUserId, name: row.name, email: null });
      balance.fundPutInCents += row.putInCents;
      balance.fundShareCents += row.shareCents;
    }
    const leftCents = fund.split.reduce((sum, row) => sum + row.putInCents - row.shareCents, 0);
    if (fund.split.length > 0) entry(fund.holder).fundHeldCents += leftCents;
  }

  for (const settlement of settlements) {
    const cents = toCents(settlement.amount);
    entry(settlement.fromAdminUser).sentCents += cents;
    entry(settlement.toAdminUser).receivedCents += cents;
  }

  // Kept for the next trip: the people carrying over aren't paid back their
  // unspent part, and all of it ends up with the keeper. Each carries only
  // what's still coming to them (their leftover, less anything they owe or
  // have already been paid back), so nothing they owe is kept. The holder's
  // own part counts in full: they already hold it. Everyone else is paid back
  // as usual, and the holder still settles with everyone.
  if (fund?.keeper && fund.split.length > 0) {
    const carrying = new Set(fund.carryIds ?? []);
    let keptCents = 0;
    for (const row of fund.split) {
      if (!carrying.has(row.adminUserId)) continue;
      const balance = entry({ id: row.adminUserId, name: row.name, email: null });
      const stillDue = owedFromMoney(balance) + balance.sentCents - balance.receivedCents + balance.fundHeldCents;
      const carried = Math.min(Math.max(0, row.putInCents - row.shareCents), Math.max(0, stillDue));
      balance.fundCarriedCents += carried;
      keptCents += carried;
    }
    entry(fund.keeper).fundKeepingCents += keptCents;
  }

  const balances = Array.from(byId.values());
  for (const balance of balances) {
    balance.pendingCents = owedFromMoney(balance) + balance.sentCents - balance.receivedCents;
  }
  // Biggest creditors first, then those who are square, then debtors.
  balances.sort((a, b) => b.pendingCents - a.pendingCents || a.name.localeCompare(b.name));
  // Whoever keeps the fund, when it's in the balances: everyone settles with them.
  const fundHolderId = fund && fund.split.length > 0 ? fund.holder.id : null;
  return { balances, totalCents, expenseCount: expenses.length, fundHolderId };
}
