import { Marked } from "marked";

import { parseMarkdownHeading } from "./notebook-outline.js";
import { setextLevelAt } from "./setext-heading.js";
import type { NotebookCell } from "./types.js";
import { MIND_MAP_ROOT_MARKDOWN } from "./markdown-cells-constants.js";

const joinSource = (source: string | string[]): string =>
  Array.isArray(source) ? source.join("") : source;

/** Index of the line that closes YAML front matter, or -1 without any. */
const frontMatterEnd = (lines: string[]): number =>
  lines[0]?.trimEnd() === "---"
    ? lines.findIndex(
        (line, index) => index > 0 && /^(?:---|\.\.\.)\s*$/.test(line),
      )
    : -1;

const lexer = new Marked();

/** A formula longer than this is a stray `$$` finding another one. */
const MAX_FORMULA_LINES = 60;

/**
 * Lines (0-based) where a heading starts, as the Markdown parser sees them: a
 * `#` in code, HTML or a list is none. Two things the parser does not know are
 * added: front matter and `$$ … $$` formulas have no headings.
 */
const headingLines = (lines: string[]): { headings: Set<number>; code: Set<number> } => {
  const bodyStart = frontMatterEnd(lines) + 1;
  const text = lines.slice(bodyStart).join("\n");
  const headings = new Set<number>();
  const code = new Set<number>();
  const formulaEdges: number[] = [];
  let cursor = 0;
  let line = bodyStart;

  for (const token of lexer.lexer(text)) {
    const start = text.indexOf(token.raw, cursor);
    if (start < 0) {
      continue;
    }

    line += text.slice(cursor, start).split("\n").length - 1;
    const length = token.raw.split("\n").length - 1;

    if (token.type === "heading") {
      if (/^ {0,3}#/.test(token.raw) || setextLevelAt(lines, line) !== null) {
        headings.add(line);
      }
    } else if (token.type === "code") {
      for (let i = line; i <= line + length; i += 1) {
        code.add(i);
      }
    }
    if (/^(?:heading|paragraph|text)$/.test(token.type)) {
      token.raw.split("\n").forEach((part, i) => {
        if (((part.match(/\$\$/g) ?? []).length & 1) === 1) {
          formulaEdges.push(line + i);
        }
      });
    }

    line += length;
    cursor = start + token.raw.length;
  }

  for (let i = 0; i + 1 < formulaEdges.length; i += 1) {
    const [open, close] = [formulaEdges[i]!, formulaEdges[i + 1]!];
    if (close - open <= MAX_FORMULA_LINES) {
      for (const heading of headings) {
        if (heading > open && heading < close) {
          headings.delete(heading);
        }
      }
      i += 1;
    }
  }

  return { headings, code };
};

const splitLines = (lines: string[]): string[] => {
  const { headings, code } = headingLines(lines);
  const texts: string[] = [];
  let buffer: string[] = [];
  let blockDepth = 0;

  const flush = (): void => {
    const text = buffer.join("\n");
    if (text.trim().length > 0) {
      texts.push(text);
    }
    buffer = [];
  };

  lines.forEach((line, index) => {
    const afterBlank = index === 0 || lines[index - 1]!.trim().length === 0;

    if (headings.has(index) && (afterBlank || blockDepth === 0) && buffer.length > 0) {
      flush();
    }

    if (!code.has(index)) {
      const trimmed = line.trim();
      if (/^:{3,}$/.test(trimmed)) {
        blockDepth = Math.max(0, blockDepth - 1);
      } else if (/^:{3,}\s*[\w{]/.test(trimmed)) {
        blockDepth += 1;
      }
    }

    buffer.push(line);
  });

  flush();
  return texts;
};

/** The last few texts split: a sync asks about the same one several times. */
const recent = new Map<string, string[]>();

/**
 * Split markdown into notebook cells: every heading starts a new cell, with or
 * without a blank line before it. Inside a `:::` block only a heading after a
 * blank line does, so that a block written tightly stays whole.
 */
export const splitMarkdownIntoCells = (markdown: string): NotebookCell[] => {
  const normalized = markdown.replace(/\r\n/g, "\n");
  let texts = recent.get(normalized);

  if (!texts) {
    texts = splitLines(normalized.split("\n"));
    recent.set(normalized, texts);
    if (recent.size > 4) {
      recent.delete(recent.keys().next().value!);
    }
  }

  return texts.map((source) => ({ cell_type: "markdown", source }));
};

/**
 * Root added only for the outline; not part of the file until the user edits
 * it, so documents without a leading H1 (e.g. front matter) round-trip intact.
 */
const syntheticRootCell = (): NotebookCell => ({
  cell_type: "markdown",
  metadata: { kuusi: { syntheticRoot: true } },
  source: MIND_MAP_ROOT_MARKDOWN,
});

const isUneditedSyntheticRoot = (cell: NotebookCell): boolean => {
  const kuusi = cell.metadata?.kuusi as { syntheticRoot?: unknown } | undefined;

  return (
    kuusi?.syntheticRoot === true &&
    joinSource(cell.source).trim() === MIND_MAP_ROOT_MARKDOWN.trim()
  );
};

/** Ensure at least one H1 root exists for Kuusi outline (matches new mind maps). */
export const ensureMarkdownMindMapRoot = (
  cells: NotebookCell[],
): NotebookCell[] => {
  if (cells.length === 0) {
    return [{ cell_type: "markdown", source: MIND_MAP_ROOT_MARKDOWN }];
  }

  const first = cells[0];

  if (first?.cell_type !== "markdown") {
    return [syntheticRootCell(), ...cells];
  }

  const heading = parseMarkdownHeading(joinSource(first.source));

  if (!heading || heading.level !== 1) {
    return [syntheticRootCell(), ...cells];
  }

  return cells;
};

/** Parse a `.md` file into Kuusi notebook cells. */
export const markdownDocumentToCells = (markdown: string): NotebookCell[] =>
  ensureMarkdownMindMapRoot(splitMarkdownIntoCells(markdown));

/**
 * 0-based source line where each mind-map cell starts. A synthetic root cell
 * (not present in the file) starts at the previous cell's line, i.e. 0.
 */
export const markdownCellStartLines = (source: string): number[] => {
  const normalized = source.replace(/\r\n/g, "\n");
  const cells = markdownDocumentToCells(normalized);
  const starts: number[] = [];
  let searchFrom = 0;

  for (const cell of cells) {
    const text = joinSource(cell.source).replace(/\s+$/u, "");

    if (!text) {
      starts.push(starts[starts.length - 1] ?? 0);
      continue;
    }

    const idx = normalized.indexOf(text, searchFrom);
    const startLine =
      idx >= 0
        ? normalized.slice(0, idx).split("\n").length - 1
        : (starts[starts.length - 1] ?? 0);

    starts.push(Math.max(0, startLine));
    searchFrom = idx >= 0 ? idx + text.length : searchFrom;
  }

  return starts;
};

/** 0-based source line of a mind-map cell for the same markdown. */
export const markdownCellIndexToLine = (
  source: string,
  cellIndex: number,
): number => {
  const starts = markdownCellStartLines(source);

  if (starts.length === 0) {
    return 0;
  }

  return starts[Math.max(0, Math.min(cellIndex, starts.length - 1))] ?? 0;
};

/** Map a 0-based source line to a mind-map cell index for the same markdown. */
export const markdownLineToCellIndex = (
  source: string,
  line: number,
): number => {
  const starts = markdownCellStartLines(source);

  if (starts.length === 0) {
    return 0;
  }

  const target = Math.max(0, line);
  let activeIndex = 0;

  for (let index = 0; index < starts.length; index += 1) {
    if (starts[index]! <= target) {
      activeIndex = index;
    }
  }

  return activeIndex;
};

/** Serialize mind-map markdown cells back to a `.md` file. */
export const cellsToMarkdownDocument = (cells: NotebookCell[]): string => {
  const parts = cells
    .filter(
      (cell) => cell.cell_type === "markdown" && !isUneditedSyntheticRoot(cell),
    )
    // Blank lines at the end go; the last line itself stays as it was written.
    .map((cell) => joinSource(cell.source).replace(/\n\s*$/u, ""))
    .filter((text) => text.trim().length > 0);

  if (parts.length === 0) {
    return MIND_MAP_ROOT_MARKDOWN;
  }

  return `${parts.join("\n\n")}\n`;
};
