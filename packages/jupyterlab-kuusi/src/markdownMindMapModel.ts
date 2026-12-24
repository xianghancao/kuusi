import type { DocumentRegistry } from "@jupyterlab/docregistry";
import type { PartialJSONObject } from "@lumino/coreutils";
import { NotebookModel, type INotebookModel } from "@jupyterlab/notebook";
import {
  cellsToMarkdownDocument,
  markdownDocumentToCells,
  type NotebookCell,
} from "kuusi-kernel";

import { updateSharedText } from "./textSplice";

const joinSource = (source: string | string[]): string =>
  Array.isArray(source) ? source.join("") : source;

export const createMarkdownMindMapNotebookModel = (): INotebookModel =>
  new NotebookModel();

type TextModel = DocumentRegistry.ICodeModel;

export const readTextModelSource = (model: TextModel): string =>
  model.sharedModel.getSource();

export const writeTextModelSource = (model: TextModel, markdown: string): void => {
  updateSharedText(model.sharedModel, markdown);
};

type MindMapCellSnapshot = {
  source: string;
  metadata: Record<string, unknown>;
};

/** Deterministic (key-order independent) JSON so metadata equality survives Y.Map iteration order. */
const stableStringify = (value: unknown): string => {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(",")}}`;
};

const cellsMatch = (a: MindMapCellSnapshot, b: MindMapCellSnapshot): boolean =>
  a.source === b.source && stableStringify(a.metadata) === stableStringify(b.metadata);

/**
 * Load `.md` source into an in-memory notebook used by the mind map canvas.
 *
 * Diffs against the notebook's current cells and only deletes/inserts the
 * changed range, instead of replacing every cell via `fromJSON()`: a full
 * reset gives every surviving cell a new model id, which misses the mind
 * map's per-cell dimension cache and forces every node's cell widget to be
 * torn down and rebuilt — visible as the whole canvas flashing on each edit.
 */
export const loadMarkdownIntoNotebookModel = (
  markdown: string,
  notebookModel: INotebookModel,
): void => {
  const nextCells: MindMapCellSnapshot[] = markdownDocumentToCells(markdown).map((cell) => ({
    source: joinSource(cell.source),
    metadata: cell.metadata ?? {},
  }));

  const shared = notebookModel.sharedModel;
  const prevCells = shared.cells;
  const prevSnapshot = (index: number): MindMapCellSnapshot => ({
    source: prevCells[index].getSource(),
    metadata: (prevCells[index].getMetadata() ?? {}) as Record<string, unknown>,
  });

  const maxCommon = Math.min(prevCells.length, nextCells.length);

  let prefix = 0;
  while (prefix < maxCommon && cellsMatch(prevSnapshot(prefix), nextCells[prefix])) {
    prefix += 1;
  }

  let suffix = 0;
  const maxSuffix = maxCommon - prefix;
  while (
    suffix < maxSuffix &&
    cellsMatch(
      prevSnapshot(prevCells.length - 1 - suffix),
      nextCells[nextCells.length - 1 - suffix],
    )
  ) {
    suffix += 1;
  }

  const deleteFrom = prefix;
  const deleteTo = prevCells.length - suffix;
  const insertedCells = nextCells
    .slice(prefix, nextCells.length - suffix)
    .map((cell) => ({
      cell_type: "markdown" as const,
      metadata: cell.metadata as PartialJSONObject,
      source: cell.source,
    }));

  if (deleteTo === deleteFrom && insertedCells.length === 0) {
    return;
  }

  shared.transact(() => {
    if (deleteTo > deleteFrom) {
      shared.deleteCellRange(deleteFrom, deleteTo);
    }
    if (insertedCells.length > 0) {
      shared.insertCells(deleteFrom, insertedCells);
    }
  });
};

/** Write the current mind map notebook back to markdown text. */
export const notebookModelToMarkdown = (notebookModel: INotebookModel): string => {
  const cells: NotebookCell[] = [];

  for (let index = 0; index < notebookModel.cells.length; index += 1) {
    const cell = notebookModel.cells.get(index);

    if (!cell || cell.type !== "markdown") {
      continue;
    }

    const metadata: Record<string, unknown> = {};
    const kuusi = cell.getMetadata("kuusi");

    if (kuusi !== undefined) {
      metadata.kuusi = kuusi;
    }

    const snapshot: NotebookCell = {
      cell_type: "markdown",
      source: cell.sharedModel.getSource(),
    };

    if (Object.keys(metadata).length > 0) {
      snapshot.metadata = metadata;
    }

    cells.push(snapshot);
  }

  return cellsToMarkdownDocument(cells);
};

/**
 * The mind map round trip is lossy (blank-line runs collapse, CRLF becomes LF,
 * a trailing newline is added). Compare through this form so that formatting
 * the map would normalize anyway is not mistaken for a user edit.
 */
export const normalizeMarkdownForMindMap = (markdown: string): string =>
  cellsToMarkdownDocument(markdownDocumentToCells(markdown));

/** True when the map already shows `markdown` (modulo round-trip normalization). */
export const notebookModelMatchesMarkdown = (
  notebookModel: INotebookModel,
  markdown: string,
): boolean =>
  notebookModelToMarkdown(notebookModel) ===
  normalizeMarkdownForMindMap(markdown);

/** True when the map has the nodes that reading `markdown` anew would give. */
export const notebookModelIsSplitAs = (
  notebookModel: INotebookModel,
  markdown: string,
): boolean => {
  const wanted = markdownDocumentToCells(markdown);
  const { cells } = notebookModel.sharedModel;

  return (
    cells.length === wanted.length &&
    wanted.every(
      (cell, index) =>
        cells[index].getSource().trimEnd() === joinSource(cell.source).trimEnd(),
    )
  );
};

/** Returns whether it wrote anything. */
export const syncNotebookModelToTextContext = (
  notebookModel: INotebookModel,
  textContext: DocumentRegistry.IContext<TextModel>,
): boolean => {
  const current = readTextModelSource(textContext.model);

  // Untouched map: leave the source file's formatting alone.
  if (notebookModelMatchesMarkdown(notebookModel, current)) {
    return false;
  }

  writeTextModelSource(textContext.model, notebookModelToMarkdown(notebookModel));
  return true;
};

export const syncTextContextToNotebookModel = (
  textContext: DocumentRegistry.IContext<TextModel>,
  notebookModel: INotebookModel,
): void => {
  loadMarkdownIntoNotebookModel(readTextModelSource(textContext.model), notebookModel);
};
