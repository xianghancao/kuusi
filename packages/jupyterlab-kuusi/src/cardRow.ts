/**
 * Card "row" layout: several cards side by side, for skimming a deck fast
 * (vocabulary and the like). The arithmetic lives here, apart from the DOM,
 * so it can be tested.
 */

/** The row sizes the Layout setting offers; 1 = the classic single card. */
export const CARDS_PER_ROW_CHOICES = [1, 3, 4, 5] as const;

export type CardsPerRow = (typeof CARDS_PER_ROW_CHOICES)[number];

export const isCardsPerRow = (value: unknown): value is CardsPerRow =>
  typeof value === "number" &&
  (CARDS_PER_ROW_CHOICES as readonly number[]).includes(value);

/** Narrowest a card may get before the row shows fewer cards, in px. */
export const MIN_ROW_CARD_WIDTH = 170;

export const ROW_GAP = 14;

/**
 * How many cards actually fit: the chosen number, or fewer when the pane is
 * too narrow to give each card its minimum width (5 across a narrow pane
 * would be unreadable). Never below 1.
 */
export const effectiveCardsPerRow = (
  setting: number,
  availableWidth: number,
  minCardWidth = MIN_ROW_CARD_WIDTH,
  gap = ROW_GAP,
): number => {
  if (setting <= 1) {
    return 1;
  }
  const fit = Math.floor((availableWidth + gap) / (minCardWidth + gap));
  return Math.max(1, Math.min(setting, fit));
};

/**
 * The first card of the row after paging `direction` (+1 / −1) from `start`
 * through `total` cards, a whole row at a time. Past the end it wraps to the
 * first row; before the start, to the last (which may be short).
 */
export const pageRowStart = (
  start: number,
  direction: 1 | -1,
  perRow: number,
  total: number,
): { start: number; wrapped: boolean } => {
  if (total <= 0 || perRow <= 0) {
    return { start: 0, wrapped: false };
  }
  const next = start + direction * perRow;
  if (next >= total) {
    return { start: 0, wrapped: true };
  }
  if (next < 0) {
    return { start: Math.floor((total - 1) / perRow) * perRow, wrapped: true };
  }
  return { start: next, wrapped: false };
};

/** "4–6 / 20" — the range on screen out of the whole deck. */
export const rowCounterLabel = (
  start: number,
  perRow: number,
  total: number,
): string => {
  if (total <= 0) {
    return "—";
  }
  const first = start + 1;
  const last = Math.min(total, start + perRow);
  return first === last ? `${first} / ${total}` : `${first}–${last} / ${total}`;
};
