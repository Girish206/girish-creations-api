import { prisma } from "../src/lib/prisma";

// One-off: moves past expenses into the categories added later (Desserts &
// Ice Cream, Flowers, Printing & Photocopy, Education Loan EMI, ATM
// Withdrawal), going by the words in their description and bill items, the
// same words the app's category guess uses for new ones.
//
// Careful by design: an expense only moves out of a broad category it would
// have landed in before the new one existed (e.g. "ice cream" out of Snacks &
// Beverages or Food & Dining, never out of something chosen on purpose like
// Groceries). Custom (member-owned) categories are never touched.
//
// Dry run by default — prints what would move and changes nothing:
//   npm run migrate:recategorise
// Then apply it:
//   npm run migrate:recategorise -- --apply

const apply = process.argv.includes("--apply");
const key = (name: string) => name.trim().toLowerCase();

const RULES: { to: string; words: string[]; from: string[]; unless?: string[] }[] = [
  {
    to: "Desserts & Ice Cream",
    words: ["ice cream", "icecream", "dessert", "desserts", "cake", "cakes", "kulfi", "baskin robbins"],
    from: ["Snacks & Beverages", "Food & Dining", "Other"],
    // A "cake shop" is a bakery, which has a category of its own.
    unless: ["cake shop"],
  },
  {
    to: "Flowers",
    words: ["flower", "flowers", "florist", "bouquet", "garland"],
    from: ["Gifts & Donations", "Gifts", "Shopping", "Other"],
  },
  {
    to: "Printing & Photocopy",
    words: ["printing", "printout", "print out", "xerox", "photocopy", "scanning", "lamination"],
    from: ["Office Supplies", "Work", "Books & Stationery", "Education", "Other"],
  },
  {
    to: "Education Loan EMI",
    words: ["education loan", "student loan"],
    from: ["Loans & EMIs", "Education", "Other"],
  },
  {
    to: "ATM Withdrawal",
    words: ["atm", "cash withdrawal", "withdrawal", "withdrew cash"],
    from: ["Other"],
    // An ATM fee is a bank charge, not cash taken out.
    unless: ["charge", "charges", "fee", "fees"],
  },
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A whole word or phrase, so "atm" doesn't match "atmosphere".
const hasPhrase = (text: string, phrase: string) =>
  new RegExp(`(^|[^\\p{L}\\p{N}])${escape(phrase)}($|[^\\p{L}\\p{N}])`, "iu").test(text);

async function main() {
  const shared = await prisma.expenseCategory.findMany({
    where: { OR: [{ ownerAdminUserId: null }, { ownerAdminUserId: { isSet: false } }] },
    select: { id: true, name: true },
  });
  const byName = new Map(shared.map((category) => [key(category.name), category]));
  const nameById = new Map(shared.map((category) => [category.id, category.name]));

  let moved = 0;
  for (const rule of RULES) {
    const target = byName.get(key(rule.to));
    if (!target) {
      console.log(`! ${rule.to} doesn't exist yet: run npm run seed:categories first`);
      continue;
    }
    const fromIds = rule.from.map((name) => byName.get(key(name))?.id).filter((id): id is bigint => id !== undefined);
    if (!fromIds.length) continue;
    const candidates = await prisma.expense.findMany({
      where: { categoryId: { in: fromIds } },
      select: { id: true, description: true, items: true, categoryId: true, amount: true, date: true },
    });
    const matches = candidates.filter((expense) => {
      const text = [expense.description ?? "", ...expense.items.map((item) => item.name)].join(" \n ");
      return (
        rule.words.some((word) => hasPhrase(text, word)) && !(rule.unless ?? []).some((word) => hasPhrase(text, word))
      );
    });
    console.log(`\n${rule.to}: ${matches.length} to move`);
    for (const expense of matches) {
      console.log(
        `  #${expense.id} ${expense.date.toISOString().slice(0, 10)} ₹${expense.amount} "${expense.description ?? ""}"` +
          `  ${nameById.get(expense.categoryId)} → ${rule.to}`,
      );
    }
    if (apply && matches.length) {
      await prisma.expense.updateMany({
        where: { id: { in: matches.map((expense) => expense.id) } },
        data: { categoryId: target.id },
      });
    }
    moved += matches.length;
  }
  console.log(`\n${apply ? "Moved" : "Would move"} ${moved} expenses.${apply ? "" : " Add --apply to move them."}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
