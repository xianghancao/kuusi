// The items of the "/" insert menu and how a typed query narrows them. Pure data
// and string logic (no DOM, no CodeMirror), so it can be unit-tested on its own.
//
// Every item produces plain Markdown (or the HTML Kuusi already writes for images),
// so the file stays readable by any other Markdown tool.

import { buildMarkdownTable } from "../markdownFormat";

export type SlashGroup = "basic" | "layout" | "mathCode" | "media";

export const SLASH_GROUP_ORDER: readonly SlashGroup[] = [
  "basic",
  "layout",
  "mathCode",
  "media",
];

export interface SlashItem {
  id: string;
  group: SlashGroup;
  /** English label; translated when shown. */
  label: string;
  /** Extra words the query also matches (not translated). */
  keywords: string;
  /** Short glyph shown beside the label. */
  glyph: string;
  /**
   * Text that replaces the typed "/query". `caret` is where the cursor goes,
   * counted from the start of `text`; `caretEnd` extends it to a selection.
   */
  build: () => { text: string; caret: number; caretEnd?: number };
}

const url = "https://";

const prefix = (text: string): ReturnType<SlashItem["build"]> => ({
  text,
  caret: text.length,
});

const item = (
  id: string,
  group: SlashGroup,
  label: string,
  glyph: string,
  keywords: string,
  build: SlashItem["build"],
): SlashItem => ({ id, group, label, glyph, keywords, build });

const heading = (level: number): SlashItem =>
  item(
    `h${level}`,
    "basic",
    `Heading ${level}`,
    `H${level}`,
    `heading title h${level} ${"#".repeat(level)}`,
    () => prefix(`${"#".repeat(level)} `),
  );

export const SLASH_ITEMS: readonly SlashItem[] = [
  heading(1),
  heading(2),
  heading(3),
  heading(4),
  heading(5),
  heading(6),
  item("bullet", "basic", "Bulleted list", "•", "list ul unordered bullet", () =>
    prefix("- "),
  ),
  item("numbered", "basic", "Numbered list", "1.", "list ol ordered number", () =>
    prefix("1. "),
  ),
  item("todo", "basic", "To-do list", "☐", "task checkbox check todo", () =>
    prefix("- [ ] "),
  ),
  item("quote", "basic", "Quote", "”", "blockquote cite", () => prefix("> ")),

  item("table", "layout", "Table", "▦", "grid rows columns", () => {
    // buildMarkdownTable wraps the table in newlines; the caret goes in the first cell.
    const text = buildMarkdownTable(3, 2);
    return { text, caret: text.indexOf("| ") + 2 };
  }),

  item("code", "mathCode", "Code block", "</>", "fence snippet pre", () => {
    const text = "```\n\n```";
    return { text, caret: 4 };
  }),
  item("math-inline", "mathCode", "Inline math", "$", "latex formula equation", () => ({
    text: "$$",
    caret: 1,
  })),
  item("math-display", "mathCode", "Display math", "∑", "latex formula equation block", () => {
    const text = "$$\n\n$$";
    return { text, caret: 3 };
  }),

  item("image", "media", "Image", "▣", "picture photo img", () => {
    const text = `![image](${url})`;
    const start = text.indexOf(url);
    return { text, caret: start, caretEnd: start + url.length };
  }),
  item("link", "media", "Link", "↗", "url href hyperlink", () => {
    const text = `[link](${url})`;
    const start = text.indexOf(url);
    return { text, caret: start, caretEnd: start + url.length };
  }),
];

/** Items matching what was typed after the "/", in menu order. Empty query = all. */
export const filterSlashItems = (
  query: string,
  translate: (label: string) => string = (label) => label,
): SlashItem[] => {
  const q = query.trim().toLowerCase();
  if (!q) {
    return [...SLASH_ITEMS];
  }
  return SLASH_ITEMS.filter((it) => {
    const haystack =
      `${it.label} ${translate(it.label)} ${it.keywords}`.toLowerCase();
    // Every typed word must appear somewhere ("head 2" finds "Heading 2").
    return q.split(/\s+/).every((word) => haystack.includes(word));
  });
};

export interface SlashTrigger {
  /** Offset in the document of the "/" itself. */
  from: number;
  /** What was typed after it. */
  query: string;
}

const FENCE = /^\s*(```|~~~)/;

/**
 * Whether typing at `cursor` should open the menu: the line so far is only
 * whitespace, a "/" and a short query, and the cursor is not inside a fenced
 * code block. Returns where the "/" is and the query.
 */
export const findSlashTrigger = (
  doc: string,
  cursor: number,
): SlashTrigger | null => {
  const lineStart = doc.lastIndexOf("\n", cursor - 1) + 1;
  const before = doc.slice(lineStart, cursor);
  const match = /^(\s*)\/([^\s/]*(?: [^\s/]*)?)$/.exec(before);
  if (!match) {
    return null;
  }
  // Inside a fenced code block a "/" is just code.
  let inFence = false;
  for (const line of doc.slice(0, lineStart).split("\n")) {
    if (FENCE.test(line)) {
      inFence = !inFence;
    }
  }
  if (inFence) {
    return null;
  }
  const from = lineStart + (match[1] ?? "").length;
  return { from, query: match[2] ?? "" };
};
