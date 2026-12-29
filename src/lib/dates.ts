const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function parseIsoDate(iso: string): Date {
  const match = ISO_DATE_RE.exec(iso);
  if (!match) {
    throw new Error(`Invalid ISO date string: "${iso}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Non-existent calendar date: "${iso}"`);
  }

  return date;
}

export function formatIsoDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isWeekend(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

export function isWeekendIso(iso: string): boolean {
  return isWeekend(parseIsoDate(iso));
}

/**
 * Adds working days (Monday-Friday, ignoring public holidays).
 * Day 1 is the first working day strictly after `startIso`.
 */
export function addWorkingDays(startIso: string, workingDays: number): string {
  if (!Number.isInteger(workingDays) || workingDays < 0) {
    throw new Error(`workingDays must be a non-negative integer, got ${workingDays}`);
  }
  const cursor = parseIsoDate(startIso);
  let remaining = workingDays;

  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (!isWeekend(cursor)) {
      remaining -= 1;
    }
  }

  return formatIsoDate(cursor);
}

/**
 * Signed working-day delta from `fromIso` (exclusive) to `toIso` (inclusive).
 * - Returns 0 when dates are equal.
 * - Positive when `toIso` is after `fromIso` (e.g. Fri -> Mon = +1).
 * - Negative when `toIso` is before `fromIso` (e.g. Mon -> Fri = -1).
 */
export function workingDaysBetween(fromIso: string, toIso: string): number {
  const from = parseIsoDate(fromIso);
  const to = parseIsoDate(toIso);

  if (from.getTime() === to.getTime()) return 0;

  const step = to.getTime() > from.getTime() ? 1 : -1;
  const cursor = new Date(from.getTime());
  let count = 0;

  if (step === 1) {
    while (cursor.getTime() < to.getTime()) {
      cursor.setTime(cursor.getTime() + MS_PER_DAY);
      if (!isWeekend(cursor)) {
        count += 1;
      }
    }
    return count;
  }

  while (cursor.getTime() > to.getTime()) {
    if (!isWeekend(cursor)) {
      count -= 1;
    }
    cursor.setTime(cursor.getTime() - MS_PER_DAY);
  }
  return count;
}

export function formatShortDate(iso: string): string {
  const date = parseIsoDate(iso);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatLongDate(iso: string): string {
  const date = parseIsoDate(iso);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatCustomerDate(iso: string): string {
  const date = parseIsoDate(iso);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
