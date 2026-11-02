import type { NotebookPanel } from "@jupyterlab/notebook";

/**
 * Remember the active cell, caret / selection and whether the notebook was in
 * edit mode, then put them back after a revert from disk (auto-reload), so the
 * caret is not thrown to the first cell.
 *
 * Why this is more than a one-shot restore: Jupyter 4's notebook is *windowed*
 * (virtualised). After `context.revert()` the cells are rebuilt over several
 * frames, the target cell's editor is created only once it is scrolled into
 * view, and the notebook resets `activeCellIndex` to 0 as part of that rebuild —
 * on a tick we cannot predict. The old restore used `node.scrollTop` (not the
 * windowed scroll container, so it slid the view to the top) and read
 * `widgets[index].editor` once (null for a not-yet-rendered cell, so the caret
 * was never put back). This version scrolls with `scrollToItem`, re-asserts the
 * active cell across a short window to win the race against the reset, and waits
 * for the editor to exist before restoring the caret.
 */
export const captureNotebookViewState = (
  panel: NotebookPanel,
): (() => void) | null => {
  const notebook = panel.content;
  const index = notebook.activeCellIndex;

  if (index < 0) {
    return null;
  }

  const selection = notebook.activeCell?.editor?.getSelection?.();
  const position = notebook.activeCell?.editor?.getCursorPosition?.();
  const editing = notebook.mode === "edit";

  return () => {
    // Safety cap: stop re-asserting after this even if the caret never settles,
    // so we never fight the user for long if something unexpected happens.
    const deadline = Date.now() + 1000;

    const tick = (): void => {
      if (panel.isDisposed || index >= notebook.widgets.length) {
        return;
      }

      // Re-assert the active cell: the revert's rebuild resets it to 0 on a tick
      // we cannot predict, so put it back (and scroll it into view) each pass.
      if (notebook.activeCellIndex !== index) {
        notebook.activeCellIndex = index;
      }
      void notebook.scrollToItem?.(index, "smart");

      // The windowed renderer builds the editor only once the cell is in view;
      // once it exists, restore the caret and stop — continuing would fight the
      // user if they have since clicked elsewhere.
      const editor = notebook.widgets[index]?.editor;
      if (editor) {
        if (selection) {
          editor.setSelection(selection);
        } else if (position) {
          editor.setCursorPosition(position);
        }
        if (editing) {
          notebook.mode = "edit";
          editor.focus();
        }
        return;
      }

      if (Date.now() < deadline) {
        window.setTimeout(tick, 60);
      }
    };

    // Start after the current frame so the revert's own rebuild settles first.
    window.setTimeout(tick, 0);
  };
};
