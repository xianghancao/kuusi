/**
 * Card View answer stats: right/wrong counts per card, per document.
 * Same storage tier and shape as Mind Map's `viewBehavior.ts` (`saveView`/
 * `loadSavedView`) — plain `localStorage`, one JSON blob, keyed by document
 * path, capped entry count. Lighter than Kuusi AI's `.agent` sidecar, which
 * is unnecessary here (no multi-device sync, nothing to hand off to a server).
 */

export type CardOutcome = "right" | "wrong";

export type CardStat = { right: number; wrong: number; lastSeen: number };

export type DocumentCardStats = Record<string, CardStat>;

const STATS_KEY = "jupyterlab-kuusi:card-stats";
const MAX_DOCUMENTS = 50;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

type AllStats = Record<string, { at: number; cards: DocumentCardStats }>;

const readAll = (storage: StorageLike): AllStats => {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STATS_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as AllStats) : {};
  } catch {
    return {};
  }
};

const isCardStat = (value: unknown): value is CardStat =>
  Boolean(value) &&
  typeof value === "object" &&
  Number.isFinite((value as CardStat).right) &&
  Number.isFinite((value as CardStat).wrong);

export const loadCardStats = (
  storage: StorageLike,
  path: string,
): DocumentCardStats => {
  const entry = readAll(storage)[path];
  if (!entry || typeof entry.cards !== "object") {
    return {};
  }
  const out: DocumentCardStats = {};
  for (const [cardId, stat] of Object.entries(entry.cards)) {
    if (isCardStat(stat)) {
      out[cardId] = stat;
    }
  }
  return out;
};

export const recordCardOutcome = (
  storage: StorageLike,
  path: string,
  cardId: string,
  outcome: CardOutcome,
  now = Date.now(),
): DocumentCardStats => {
  const all = readAll(storage);
  const cards = { ...(all[path]?.cards ?? {}) };
  const previous = isCardStat(cards[cardId])
    ? cards[cardId]
    : { right: 0, wrong: 0, lastSeen: 0 };
  cards[cardId] = {
    right: previous.right + (outcome === "right" ? 1 : 0),
    wrong: previous.wrong + (outcome === "wrong" ? 1 : 0),
    lastSeen: now,
  };
  all[path] = { at: now, cards };

  // Keep only the most recently used documents.
  const kept = Object.entries(all)
    .sort(([, a], [, b]) => (b.at ?? 0) - (a.at ?? 0))
    .slice(0, MAX_DOCUMENTS);

  try {
    storage.setItem(STATS_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // Storage full or blocked: remembering stats is best-effort.
  }

  return cards;
};

export type CardStatsSummary = {
  total: number;
  right: number;
  wrong: number;
  accuracy: number | null;
};

export const summarizeCardStats = (
  stats: DocumentCardStats,
): CardStatsSummary => {
  let right = 0;
  let wrong = 0;
  for (const stat of Object.values(stats)) {
    right += stat.right;
    wrong += stat.wrong;
  }
  const total = right + wrong;
  return {
    total,
    right,
    wrong,
    accuracy: total > 0 ? right / total : null,
  };
};
