/** Shared command ids — kept separate to avoid circular imports. */

import type { JupyterFrontEnd } from "@jupyterlab/application";

/** JupyterLab "single document" mode: one document at a time, no splits. */
export const isSingleDocumentMode = (app: JupyterFrontEnd): boolean =>
  (app.shell as { mode?: string }).mode === "single-document";

export const OPEN_KUUSI_SPLIT_WORKSPACE_COMMAND =
  "jupyterlab-kuusi:open-split-workspace";

/** Add or remove the complementary pane (editor ⇄ render view) for a document. */
export const TOGGLE_KUUSI_SPLIT_WORKSPACE_COMMAND =
  "jupyterlab-kuusi:toggle-split-workspace";

export const SWITCH_KUUSI_RENDER_VIEW_COMMAND =
  "jupyterlab-kuusi:switch-render-view";

/** Single-document mode: bring the source editor back in front of a render view. */
export const SHOW_KUUSI_EDITOR_COMMAND = "jupyterlab-kuusi:show-editor";

/**
 * Where the render-view switcher's highlight was on the previous page
 * ("editor" or a view id), so the next switcher starts there and slides across.
 */
export const switcherOrigin: { key: string | null } = { key: null };

/**
 * Whether a document currently shows the source editor and a render view side
 * by side. Set by the split-workspace plugin; the toolbar switcher reads it to
 * light its split toggle without importing the split module (which would form a
 * cycle through the toolbar chrome).
 */
export const splitState: { isOpen: (path: string) => boolean } = {
  isOpen: () => false,
};
