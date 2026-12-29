// Kuusi Cells — pure Markdown <-> flat cell list conversion. No
// `@jupyterlab/*` or `@lumino/*` imports, so it is unit-testable without a
// browser (the same AC-1 rule `ai/core` follows).
//
// The view is a real notebook, so cells are a flat list. Splitting is
// `splitMarkdownIntoCells` from `kuusi-kernel` — the one Mind Map uses — so
// both views agree on where one cell ends and the next begins. It partitions
// the source's *lines*: each cell boundary swallows exactly one "\n", which
// `cellsToMarkdown` puts back, so an untouched document round-trips exactly.

import { splitMarkdownIntoCells } from "kuusi-kernel";

const joinSource = (source: string | string[]): string =>
  Array.isArray(source) ? source.join("") : source;

/** Markdown source of each cell, in document order. */
export const markdownToCellSources = (markdown: string): string[] =>
  splitMarkdownIntoCells(markdown).map((cell) => joinSource(cell.source));

/**
 * The document text for `sources`. A cell followed by another must end with
 * a newline (the blank line that separates it) or the next cell's heading
 * would stop being a cell boundary when the file is read back — cells split
 * off by hand in the notebook have none. Cells from `markdownToCellSources`
 * already do where the file has a blank line; headings without one gain it, so
 * the view does not write a document back that was not edited.
 */
export const cellsToMarkdown = (sources: readonly string[]): string =>
  sources
    .map((source, index) =>
      index < sources.length - 1 && !source.endsWith("\n")
        ? `${source}\n`
        : source,
    )
    .join("\n");
