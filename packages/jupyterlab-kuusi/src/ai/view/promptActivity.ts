/**
 * "User Activity" in the Kuusi AI drawer: how many prompts were sent on which
 * day. Pure date arithmetic, so it can be tested without a DOM — the chat
 * widget only draws what these return, either as a GitHub-style calendar or
 * as a bar chart over the last days.
 */

export type ActivityLevel = 0 | 1 | 2 | 3 | 4;

export interface CalendarCell {
  /** Local date, `YYYY-MM-DD`. */
  key: string;
  count: number;
  level: ActivityLevel;
  /** After today: drawn as an empty slot, never counted. */
  future: boolean;
}

export interface DayBar {
  key: string;
  count: number;
}

const pad = (n: number): string => String(n).padStart(2, "0");

/** Local calendar day of a date, `YYYY-MM-DD`. */
export const dayKey = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** A message timestamp is Unix seconds (`.agent`) or milliseconds. */
export const timestampToDate = (raw: number): Date | null => {
  if (!Number.isFinite(raw)) {
    return null;
  }
  const date = new Date(raw > 1e12 ? raw : raw * 1000);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** Prompts per local day. Timestamps that cannot be read are skipped. */
export const countByDay = (timestamps: readonly number[]): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const raw of timestamps) {
    const date = timestampToDate(raw);
    if (date) {
      const key = dayKey(date);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
};

/** 0 = none; 1–4 spread over 1..max so a quiet chat still shows contrast. */
export const levelFor = (count: number, max: number): ActivityLevel => {
  if (count <= 0 || max <= 0) {
    return 0;
  }
  return Math.min(4, Math.max(1, Math.ceil((count / max) * 4))) as ActivityLevel;
};

const addDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/**
 * `weeks` columns of seven days, Monday first, the last column holding today.
 * Days after today are marked `future`.
 */
export const buildCalendar = (
  counts: ReadonlyMap<string, number>,
  today: Date,
  weeks: number,
): CalendarCell[][] => {
  const sinceMonday = (today.getDay() + 6) % 7;
  const firstMonday = addDays(today, -sinceMonday - 7 * (weeks - 1));
  const todayKey = dayKey(today);
  const max = Math.max(0, ...counts.values());
  const columns: CalendarCell[][] = [];

  for (let week = 0; week < weeks; week += 1) {
    const column: CalendarCell[] = [];
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const date = addDays(firstMonday, week * 7 + weekday);
      const key = dayKey(date);
      const future = key > todayKey;
      const count = future ? 0 : (counts.get(key) ?? 0);
      column.push({ key, count, level: levelFor(count, max), future });
    }
    columns.push(column);
  }

  return columns;
};

/** The last `days` days, oldest first, ending today. */
export const buildBars = (
  counts: ReadonlyMap<string, number>,
  today: Date,
  days: number,
): DayBar[] => {
  const bars: DayBar[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const key = dayKey(addDays(today, -offset));
    bars.push({ key, count: counts.get(key) ?? 0 });
  }
  return bars;
};
