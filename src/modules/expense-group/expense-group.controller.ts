import type { Request, Response } from "express";
import { z } from "zod";
import { isSuperAdmin } from "../../middleware/auth";
import * as expenseGroupService from "./expense-group.service";
import { listGroupExpenses } from "../expense/expense.service";
import { amountSchema, dateSchema } from "../../utils/money";
import { parseId } from "../../utils/parseId";

function requestingAdmin(req: Request) {
  return { id: BigInt(req.admin!.sub), isSuperAdmin: isSuperAdmin(req.admin) };
}

export async function listExpenseGroupsHandler(req: Request, res: Response) {
  const admin = requestingAdmin(req);
  // Monthly groups that start themselves: this month's is made first, so it's listed.
  await expenseGroupService.runDueMonthlyGroups(admin);
  const items = await expenseGroupService.listExpenseGroups(admin);
  res.json({ data: items });
}

const groupSchema = z.object({
  name: z.string().trim().min(1),
  startDate: dateSchema.nullable().optional(),
  endDate: dateSchema.nullable().optional(),
  memberAdminUserIds: z.array(z.coerce.bigint()).optional(),
  monthly: z.boolean().optional(),
  autoNextMonth: z.boolean().optional(),
});

export async function startNextMonthHandler(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const next = await expenseGroupService.startNextMonth(id, requestingAdmin(req));
  res.status(201).json({ data: next });
}

export async function createExpenseGroupHandler(req: Request, res: Response) {
  const input = groupSchema.parse(req.body);
  const created = await expenseGroupService.createExpenseGroup(input, requestingAdmin(req));
  res.status(201).json({ data: created });
}

export async function updateExpenseGroupHandler(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const input = groupSchema.partial().parse(req.body);
  const updated = await expenseGroupService.updateExpenseGroup(id, input, requestingAdmin(req));
  res.json({ data: updated });
}

export async function deleteExpenseGroupHandler(req: Request, res: Response) {
  const id = parseId(req.params.id);
  await expenseGroupService.deleteExpenseGroup(id, requestingAdmin(req));
  res.status(204).send();
}

const closeSchema = z.object({ closed: z.boolean() });

export async function setExpenseGroupClosedHandler(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const { closed } = closeSchema.parse(req.body);
  const updated = await expenseGroupService.setExpenseGroupClosed(id, closed, requestingAdmin(req));
  res.json({ data: updated });
}

const settlingSchema = z.object({ settling: z.boolean() });

export async function setExpenseGroupSettlingHandler(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const { settling } = settlingSchema.parse(req.body);
  const updated = await expenseGroupService.setExpenseGroupSettling(id, settling, requestingAdmin(req));
  res.json({ data: updated });
}

const fundKeptSchema = z.object({
  keeperAdminUserId: z.coerce.bigint().nullable(),
  carryAdminUserIds: z.array(z.coerce.bigint()).default([]),
});

export async function setFundKeptHandler(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const { keeperAdminUserId, carryAdminUserIds } = fundKeptSchema.parse(req.body);
  const updated = await expenseGroupService.setFundKept(id, keeperAdminUserId, carryAdminUserIds, requestingAdmin(req));
  res.json({ data: updated });
}

const nextFundSchema = z.object({ name: z.string().trim().min(1).max(120) });

export async function startNextFundHandler(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const { name } = nextFundSchema.parse(req.body);
  const updated = await expenseGroupService.startNextFund(id, name, requestingAdmin(req));
  res.json({ data: updated });
}

const rerouteSchema = z.object({
  fromAdminUserId: z.coerce.bigint(),
  insteadOfAdminUserId: z.coerce.bigint(),
  toAdminUserId: z.coerce.bigint().nullable(),
});

export async function setSettleRerouteHandler(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const change = rerouteSchema.parse(req.body);
  const updated = await expenseGroupService.setSettleReroute(id, change, requestingAdmin(req));
  res.json({ data: updated });
}

const settlementSchema = z.object({
  amount: amountSchema,
  date: dateSchema,
  fromAdminUserId: z.coerce.bigint(),
  toAdminUserId: z.coerce.bigint(),
});

export async function addSettlementHandler(req: Request, res: Response) {
  const groupId = parseId(req.params.id);
  const input = settlementSchema.parse(req.body);
  const updated = await expenseGroupService.addSettlement(groupId, input, requestingAdmin(req));
  res.status(201).json({ data: updated });
}

export async function deleteSettlementHandler(req: Request, res: Response) {
  const groupId = parseId(req.params.id);
  const settlementId = parseId(req.params.settlementId);
  await expenseGroupService.deleteSettlement(groupId, settlementId, requestingAdmin(req));
  res.status(204).send();
}

const reminderSchema = z.object({ fromAdminUserId: z.coerce.bigint(), toAdminUserId: z.coerce.bigint() });

export async function remindGroupDebtHandler(req: Request, res: Response) {
  const pair = reminderSchema.parse(req.body);
  await expenseGroupService.remindGroupDebt(parseId(req.params.id), pair, requestingAdmin(req));
  res.status(204).send();
}

// The pictures of the split-up the app drew (its share card), to put in the
// email. Optional: an older app sends none, and gets the email as tables.
const splitEmailSchema = z.object({
  images: z
    .array(
      z.object({
        mimeType: z.enum(["image/jpeg", "image/png"]),
        data: z.string().min(1).regex(/^[A-Za-z0-9+/]+={0,2}$/, "Not base64"),
      }),
    )
    .max(8)
    .optional(),
});

export async function sendSplitEmailHandler(req: Request, res: Response) {
  const { images } = splitEmailSchema.parse(req.body ?? {});
  const result = await expenseGroupService.sendSplitEmail(parseId(req.params.id), requestingAdmin(req), images ?? []);
  res.json({ data: result });
}

export async function listGroupExpensesHandler(req: Request, res: Response) {
  const items = await listGroupExpenses(parseId(req.params.id), requestingAdmin(req));
  res.json({ data: items });
}
