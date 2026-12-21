// Kuusi AI core — AC-1 constraint: this module must NOT import `@jupyterlab/*`
// or `@lumino/*`. It is editor-agnostic and unit-testable without a browser.
//
// `parseAIBlocks` splits an AI reply's Markdown into independently
// renderable/insertable blocks. Each block carries its exact source `raw`, which
// is what the [+] button inserts into the active document — the whole point of
// Kuusi AI (insert source, never rendered output).

import { marked } from "marked";

export type BlockType =
  | "heading"
  | "paragraph"
  | "code"
  | "formula_block"
  | "list"
  | "blockquote"
  | "other";

export interface Block {
  /** Classified kind; drives rendering. */
  type: BlockType;
  /** Exact source Markdown for this block — the payload inserted on [+]. */
  raw: string;
  /** Heading level 1–6 (heading only). */
  depth?: number;
  /** Fenced-code language, "" when none (code only). */
  lang?: string;
}

/** A whole block that is nothing but a `$$ … $$` display-math span. */
const BLOCK_MATH = /^\$\$[\s\S]+\$\$$/;

/** marked keeps a trailing blank line on some tokens (e.g. headings); drop it so
 * `raw` is the clean block and the caller owns separators. Internal newlines and
 * trailing content inside fences are preserved. */
const trimBlock = (raw: string): string => raw.replace(/\n+$/u, "");

/** Blank lines are not allowed inside display math: LaTeX rejects them, and
 * JupyterLab's renderer only recognises a `$$ … $$` span written without them. */
const collapseBlankLinesInMath = (text: string): string =>
  text.replace(/\$\$[\s\S]*?\$\$/g, (span) => span.replace(/\n[ \t]*\n+/g, "\n"));

const countDisplayDelimiters = (text: string): number =>
  (text.match(/\$\$/g) ?? []).length;

/**
 * marked ends a paragraph at a blank line, but a `$$ … $$` display formula may
 * contain one (agents often put a blank line before the right-hand side of an
 * equation, and a line of just `=` after the left-hand side even turns it into a
 * setext heading). Left alone, that formula becomes two blocks, each with a stray `$$`.
 * Join the tokens from a paragraph with an unclosed `$$` up to the one that
 * closes it, and drop the blank lines inside the formula (see
 * collapseBlankLinesInMath). An unclosed `$$` — a partial stream — takes the rest.
 */
const joinOpenMath = (
  tokens: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> => {
  const out: Array<Record<string, unknown>> = [];
  let pending: string | null = null;
  for (const t of tokens) {
    const raw = String(t.raw ?? "");
    // A formula line followed by "=" or "---" is read as a setext heading, so a
    // heading can open a formula too.
    const prose =
      t.type === "paragraph" || t.type === "text" || t.type === "heading";
    if (pending !== null) {
      pending += raw;
      if (countDisplayDelimiters(pending) % 2 === 0) {
        out.push({ type: "paragraph", raw: collapseBlankLinesInMath(pending) });
        pending = null;
      }
      continue;
    }
    if (prose && countDisplayDelimiters(raw) % 2 === 1) {
      pending = raw;
      continue;
    }
    out.push(t);
  }
  if (pending !== null) {
    out.push({ type: "paragraph", raw: pending });
  }
  return out;
};

/**
 * Parse an AI reply (Markdown) into ordered blocks.
 *
 * Works on a complete reply and, good-enough, on a partial stream: marked's lexer
 * is lenient, so an as-yet-unterminated fence still yields a `code` block whose
 * `raw` holds what has arrived. The caller may re-parse on each streamed chunk.
 */
export function parseAIBlocks(markdown: string): Block[] {
  if (!markdown || !markdown.trim()) {
    return [];
  }

  let tokens: ReturnType<typeof marked.lexer>;
  try {
    tokens = marked.lexer(markdown);
  } catch {
    // Never throw into the render path — fall back to one paragraph.
    return [{ type: "paragraph", raw: markdown.trimEnd() }];
  }

  const blocks: Block[] = [];
  for (const t of joinOpenMath(tokens as Array<Record<string, unknown>>)) {
    const raw = trimBlock(String(t.raw ?? ""));
    if (!raw) {
      continue;
    }
    switch (t.type) {
      case "space":
        break;
      case "heading":
        blocks.push({ type: "heading", raw, depth: Number(t.depth) || 1 });
        break;
      case "code":
        blocks.push({ type: "code", raw, lang: String(t.lang ?? "").trim() });
        break;
      case "list":
        blocks.push({ type: "list", raw });
        break;
      case "blockquote":
        blocks.push({ type: "blockquote", raw });
        break;
      case "paragraph":
      case "text":
        blocks.push({
          type: BLOCK_MATH.test(raw.trim()) ? "formula_block" : "paragraph",
          raw,
        });
        break;
      default:
        // hr / table / html / anything else: keep the source, never lose content.
        blocks.push({ type: "other", raw });
    }
  }
  return blocks;
}
