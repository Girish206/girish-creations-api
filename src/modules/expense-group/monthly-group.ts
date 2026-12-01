// Monthly groups (a flat's rent and groceries): each is dated to one calendar
// month, with the month in its name ("Flat · Dec 2026"). The next month's
// group gets the same people, the next month's dates and name.

const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// "Dec 2026", "December 2026", "Sept 2026" (any case) in a name.
const MONTH_IN_NAME = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{4})\b/i;

const pad = (n: number) => String(n).padStart(2, "0");

export interface MonthWindow {
  name: string;
  startDate: string; // "YYYY-MM-DD"
  endDate: string;
}

// The first and last day of the month `day` ("YYYY-MM-DD") falls in.
export function monthOf(day: string): { startDate: string; endDate: string } {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { startDate: `${year}-${pad(month)}-01`, endDate: `${year}-${pad(month)}-${pad(lastDay)}` };
}

// The group's name for the month `startDate` is in: the month in it swapped
// (keeping its style: "December" stays long), or added when it has none.
export function nameForMonth(name: string, startDate: string): string {
  const year = Number(startDate.slice(0, 4));
  const month = Number(startDate.slice(5, 7)) - 1;
  const match = MONTH_IN_NAME.exec(name);
  if (!match) return `${name.trim()} · ${SHORT[month]} ${year}`;
  const word = match[0].split(/\s+/)[0];
  const isLong = word.length > 4 && !word.includes(".");
  const replacement = `${isLong ? LONG[month] : SHORT[month]} ${year}`;
  return name.slice(0, match.index) + replacement + name.slice(match.index + match[0].length);
}

// The month after the one starting on `startDate`.
export function nextMonthWindow(name: string, startDate: string): MonthWindow {
  const year = Number(startDate.slice(0, 4));
  const month = Number(startDate.slice(5, 7));
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`;
  return { name: nameForMonth(name, next), ...monthOf(next) };
}
