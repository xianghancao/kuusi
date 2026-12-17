// Pure logic behind the shared Outline menu (outlineMenuList.ts): numbering,
// what is visible under a depth / collapse / search state, and which heading
// "the cursor is in". No DOM and no `@jupyterlab/*` imports, so it is
// unit-testable without a browser.

export type OutlineEntry = { title: string; level: number };

/** The depth buttons are H1…H4; the last one means "H4 and everything
 * deeper", so H5/H6 headings stay reachable without buttons of their own. */
export const OUTLINE_DEPTH_BUTTONS = 4;

const DEEPEST_LEVEL = 6;

export const depthForButton = (button: number): number =>
  button >= OUTLINE_DEPTH_BUTTONS ? DEEPEST_LEVEL : button;

/**
 * Hierarchical numbers ("1", "1.2", "1.2.1") for every heading. Computed
 * from the whole list, never the visible part, so toggling the depth filter
 * or a collapse never renumbers anything. A skipped level (H1 then H3)
 * contributes no component of its own.
 */
export const outlineNumbers = (entries: readonly OutlineEntry[]): string[] => {
  const counters = new Array<number>(DEEPEST_LEVEL).fill(0);

  return entries.map(({ level }) => {
    const index = Math.min(Math.max(level, 1), DEEPEST_LEVEL) - 1;
    counters[index] += 1;
    counters.fill(0, index + 1);
    return counters.slice(0, index + 1).filter((n) => n > 0).join(".");
  });
};

/** Index of each heading's parent (nearest earlier heading with a smaller
 * level), or null for a top-level one. */
export const outlineParents = (
  entries: readonly OutlineEntry[],
): Array<number | null> => {
  const stack: number[] = [];

  return entries.map((entry, index) => {
    while (stack.length > 0 && entries[stack[stack.length - 1]!]!.level >= entry.level) {
      stack.pop();
    }
    const parent = stack.length > 0 ? stack[stack.length - 1]! : null;
    stack.push(index);
    return parent;
  });
};

/** Whether `index` has a child that the depth filter would show. */
export const hasVisibleChildren = (
  entries: readonly OutlineEntry[],
  index: number,
  maxLevel: number,
): boolean => {
  const next = entries[index + 1];

  return (
    next !== undefined &&
    next.level > entries[index]!.level &&
    next.level <= maxLevel
  );
};

export type OutlineView = {
  maxLevel: number;
  /** Indices of collapsed headings (their subtree is hidden). */
  collapsed: ReadonlySet<number>;
  /** Case-insensitive substring; non-empty replaces the tree with matches. */
  query: string;
};

/**
 * Indices to show, in order. A search ignores the depth filter and any
 * collapse — a match deep inside a folded section must still be found — and
 * lists matching headings only. Otherwise: headings down to `maxLevel`,
 * minus the subtree of every collapsed one.
 */
export const visibleOutline = (
  entries: readonly OutlineEntry[],
  view: OutlineView,
): number[] => {
  const query = view.query.trim().toLowerCase();

  if (query !== "") {
    return entries.flatMap((entry, index) =>
      entry.title.toLowerCase().includes(query) ? [index] : [],
    );
  }

  const shown: number[] = [];
  let foldedAt: number | null = null;

  entries.forEach((entry, index) => {
    if (foldedAt !== null) {
      if (entry.level > foldedAt) {
        return;
      }
      foldedAt = null;
    }

    if (entry.level > view.maxLevel) {
      return;
    }

    shown.push(index);

    if (
      view.collapsed.has(index) &&
      hasVisibleChildren(entries, index, view.maxLevel)
    ) {
      foldedAt = entry.level;
    }
  });

  return shown;
};

/** Every heading that has at least one child (what "collapse all" folds). */
export const foldableOutline = (
  entries: readonly OutlineEntry[],
  maxLevel: number,
): number[] =>
  entries.flatMap((_, index) =>
    hasVisibleChildren(entries, index, maxLevel) ? [index] : [],
  );

/**
 * The row to mark as "you are here": `current` itself when the depth filter
 * shows it, else its nearest ancestor that is shown (so a cursor inside an
 * H4 section still lights up its H2 under an H2 filter).
 */
export const currentOutlineRow = (
  entries: readonly OutlineEntry[],
  current: number | null,
  maxLevel: number,
): number | null => {
  if (current === null || current < 0 || current >= entries.length) {
    return null;
  }

  const parents = outlineParents(entries);
  let row: number | null = current;

  while (row !== null && entries[row]!.level > maxLevel) {
    row = parents[row]!;
  }

  return row;
};

/** Ancestors of `index`, nearest first. */
export const outlineAncestors = (
  entries: readonly OutlineEntry[],
  index: number,
): number[] => {
  const parents = outlineParents(entries);
  const out: number[] = [];

  for (let at = parents[index] ?? null; at !== null; at = parents[at]!) {
    out.push(at);
  }

  return out;
};

/**
 * The heading a position belongs to: the last one that starts at or before
 * `position` (a line, a cell index, a scroll offset — any ascending
 * measure). `starts` is each heading's start in document order; null when
 * the position is above the first heading.
 */
export const headingAtPosition = (
  starts: readonly number[],
  position: number,
): number | null => {
  let found: number | null = null;

  for (let index = 0; index < starts.length; index += 1) {
    if (starts[index]! <= position) {
      found = index;
    } else {
      break;
    }
  }

  return found;
};
