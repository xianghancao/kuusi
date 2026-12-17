import { NotebookModel, type INotebookModel } from "@jupyterlab/notebook";

import { cellsToMarkdown, markdownToCellSources } from "./cellsModel";

export const createCellsNotebookModel = (): INotebookModel =>
  new NotebookModel();

/** Every cell's source, in order — whatever its type: a cell the user turned
 * into a code cell is still text in the file, not something to drop. */
const notebookCellSources = (model: INotebookModel): string[] =>
  model.sharedModel.cells.map((cell) => cell.getSource());

/** The Markdown the notebook currently stands for. */
export const cellsNotebookToMarkdown = (model: INotebookModel): string =>
  cellsToMarkdown(notebookCellSources(model));

/**
 * Load `.md` source into the notebook, deleting/inserting only the cells
 * that changed. Replacing every cell would give each survivor a new model
 * id, so the notebook would tear down and rebuild every cell widget on
 * each keystroke made in the source editor — the whole view flashing and
 * the selection lost.
 */
export const loadMarkdownIntoCellsNotebook = (
  markdown: string,
  model: INotebookModel,
): void => {
  const next = markdownToCellSources(markdown);
  const shared = model.sharedModel;
  const previous = notebookCellSources(model);
  const maxCommon = Math.min(previous.length, next.length);

  let prefix = 0;
  while (prefix < maxCommon && previous[prefix] === next[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < maxCommon - prefix &&
    previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const deleteTo = previous.length - suffix;
  const inserted = next.slice(prefix, next.length - suffix);

  if (deleteTo === prefix && inserted.length === 0) {
    return;
  }

  shared.transact(() => {
    if (deleteTo > prefix) {
      shared.deleteCellRange(prefix, deleteTo);
    }
    if (inserted.length > 0) {
      shared.insertCells(
        prefix,
        inserted.map((source) => ({ cell_type: "markdown" as const, source })),
      );
    }
  });
};
