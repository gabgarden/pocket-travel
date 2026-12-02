export type IsoDate = string; // Format: YYYY-MM-DD

export interface Clock {
  today(): IsoDate;
  nowIso(): string;
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: string): value is IsoDate {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return false;
  const utc = new Date(Date.UTC(y, m - 1, d));
  return (
    utc.getUTCFullYear() === y &&
    utc.getUTCMonth() === m - 1 &&
    utc.getUTCDate() === d
  );
}

export function diffDaysInclusive(start: IsoDate, end: IsoDate): number {
  const startMs = toUtcMidnightMs(start);
  const endMs = toUtcMidnightMs(end);
  const diff = Math.round((endMs - startMs) / 86_400_000);
  return diff + 1;
}

export function compareIsoDates(a: IsoDate, b: IsoDate): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function toUtcMidnightMs(date: IsoDate): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
}
