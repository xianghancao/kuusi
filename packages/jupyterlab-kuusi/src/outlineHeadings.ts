// Pure heading extraction shared by the Outline of every view that works from
// Markdown text rather than rendered DOM (Slides, Card). No DOM and no
// `@jupyterlab/*` imports, so it is unit-testable without a browser.

export type SourceHeading = {
  title: string;
  /** 1–6. */
  level: number;
  /** 0-based line of the `#` line in the source. */
  line: number;
};

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const ATX = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;

/**
 * ATX (`# Title`) headings of a Markdown document, in order, skipping YAML
 * front matter and fenced code. Empty headings are dropped, as an empty row
 * in an outline can't be told apart from its neighbours.
 */
export const markdownHeadings = (source: string): SourceHeading[] => {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const out: SourceHeading[] = [];
  let index = 0;

  if (lines[0]?.trim() === "---") {
    const close = lines.findIndex(
      (line, at) => at > 0 && (line.trim() === "---" || line.trim() === "..."),
    );
    if (close > 0) {
      index = close + 1;
    }
  }

  let fence: string | null = null;

  for (; index < lines.length; index += 1) {
    const line = lines[index]!;
    const fenceMatch = FENCE.exec(line);

    if (fenceMatch) {
      const marker = fenceMatch[1]!;
      if (fence === null) {
        fence = marker;
      } else if (marker[0] === fence[0] && marker.length >= fence.length) {
        fence = null;
      }
      continue;
    }

    if (fence !== null) {
      continue;
    }

    const match = ATX.exec(line);
    const title = match?.[2]?.trim() ?? "";

    if (match && title !== "") {
      out.push({ title, level: match[1]!.length, line: index });
    }
  }

  return out;
};

/**
 * Which card (0-based, document order) each heading belongs to, for a deck
 * whose cards start at `cardLevel` headings. A deeper heading sits inside
 * the card it follows; a shallower one (a new chapter between cards) sits in
 * no card, so it points at the next one — the first card after it — and
 * anything before the first card points at the first. Null when there are
 * no cards at all.
 */
export const cardIndexForHeadings = (
  headings: readonly { level: number }[],
  cardLevel: number,
): Array<number | null> => {
  const total = headings.filter((h) => h.level === cardLevel).length;
  let card = -1;

  return headings.map((heading) => {
    if (total === 0) {
      return null;
    }
    if (heading.level === cardLevel) {
      card += 1;
      return card;
    }
    if (heading.level > cardLevel) {
      return Math.max(card, 0);
    }
    return Math.min(card + 1, total - 1);
  });
};

/** The heading that is card `card`'s front, or null. */
export const headingForCard = (
  headings: readonly { level: number }[],
  cardLevel: number,
  card: number,
): number | null => {
  let seen = -1;

  for (let index = 0; index < headings.length; index += 1) {
    if (headings[index]!.level === cardLevel) {
      seen += 1;
      if (seen === card) {
        return index;
      }
    }
  }

  return null;
};
