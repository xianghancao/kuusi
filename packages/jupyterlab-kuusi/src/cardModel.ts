/**
 * Split a Markdown document into flashcards: a heading at `level` starts a
 * card (its text is the front); the content under it, up to the next heading
 * at or above `level`, is the back. A heading deeper than `level` stays
 * inside the card body as ordinary content.
 *
 * Deliberately separate from `markdownSlides/splitMarkdownSlides.ts` — that
 * splitter's boundary is hardcoded to "H1, H2 or H3 together" with no way to
 * split on exactly one level, so a Card-specific walk is simpler than bolting
 * a new mode onto it. The fence/heading primitives are shared, not rederived.
 */
import {
  isFenceClose,
  isFenceOpen,
  parseAtxHeadingLine,
  stripYamlFrontMatter,
} from "./markdownSlides/splitMarkdownSlides";

export type CardHeadingLevel = 2 | 3 | 4;

/** Deck navigation order: document order, random, or weakest-first. */
export type CardOrder = "sequential" | "shuffle" | "priority";

/** Stage border/shadow weight — "none" flattens the card entirely. */
export type CardShadowWeight = "none" | "light" | "normal" | "strong";

/** How the back reveals: below the front (classic), the same but cross-faded
 * in, a real two-sided rotation where the back replaces the front, or (in
 * Dual column display) a page turn confined to the right pane while the
 * left (front) stays put. */
export type CardFlipEffect = "reveal" | "fade" | "flip3d" | "dualColumn";

/** Dual column page turn: which way the right pane's "page" hinges —
 * vertical (down the middle, turns left↔right like a book) or horizontal
 * (across the middle, flips top↕down like a calendar page). */
export type CardDualColumnAxis = "vertical" | "horizontal";

export type CardUnit = {
  /** Stable across reordering/insertion as long as the heading text itself
   * doesn't change: normalized (trimmed, whitespace-collapsed) front text. */
  id: string;
  front: string;
  body: string;
};

export const isCardHeadingLevel = (value: unknown): value is CardHeadingLevel =>
  value === 2 || value === 3 || value === 4;

export const isCardOrder = (value: unknown): value is CardOrder =>
  value === "sequential" || value === "shuffle" || value === "priority";

export const isCardShadowWeight = (value: unknown): value is CardShadowWeight =>
  value === "none" || value === "light" || value === "normal" || value === "strong";

export const isCardFlipEffect = (value: unknown): value is CardFlipEffect =>
  value === "reveal" || value === "fade" || value === "flip3d" || value === "dualColumn";

export const isCardDualColumnAxis = (value: unknown): value is CardDualColumnAxis =>
  value === "vertical" || value === "horizontal";

const normalizeId = (text: string): string => text.trim().replace(/\s+/g, " ");

/** Disambiguate two cards whose heading text is identical. */
const uniqueId = (base: string, seen: Map<string, number>): string => {
  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base} (${count + 1})`;
};

export const splitMarkdownIntoCards = (
  source: string,
  level: CardHeadingLevel,
): CardUnit[] => {
  const { body: rawBody } = stripYamlFrontMatter(source);
  const lines = rawBody.split(/\r?\n/);

  const cards: CardUnit[] = [];
  const seen = new Map<string, number>();
  let front: string | null = null;
  let bodyLines: string[] = [];
  let fence: string | null = null;

  const flush = (): void => {
    if (front === null) {
      bodyLines = [];
      return;
    }
    const text = bodyLines.join("\n").trim();
    const base = normalizeId(front);
    cards.push({ id: uniqueId(base, seen), front, body: text });
    front = null;
    bodyLines = [];
  };

  lines.forEach((line) => {
    if (fence !== null) {
      bodyLines.push(line);
      if (isFenceClose(line, fence)) {
        fence = null;
      }
      return;
    }

    const open = isFenceOpen(line);
    if (open) {
      fence = open;
      bodyLines.push(line);
      return;
    }

    const heading = parseAtxHeadingLine(line);
    if (heading) {
      if (heading.level === level) {
        flush();
        front = heading.text.trim();
        return;
      }
      if (heading.level < level) {
        // A shallower heading (e.g. H1 while splitting on H3) ends the
        // current card's body without starting a new one.
        flush();
        return;
      }
      // Deeper heading: ordinary body content.
    }

    if (front !== null) {
      bodyLines.push(line);
    }
  });

  flush();
  return cards;
};
