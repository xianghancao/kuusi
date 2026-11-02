import type { JupyterFrontEnd } from "@jupyterlab/application";
import type { IToolbarWidgetRegistry } from "@jupyterlab/apputils";
import type { IDocumentManager } from "@jupyterlab/docmanager";
import type { IDocumentWidget } from "@jupyterlab/docregistry";
import type { FileEditor } from "@jupyterlab/fileeditor";
import type { NotebookPanel } from "@jupyterlab/notebook";

import { FACTORY_EDITOR, FACTORY_NOTEBOOK } from "./defaultOpeners/constants";
import { createKuusiRenderViewSwitcher } from "./kuusiRenderViewSwitcher";

export const KUUSI_EDITOR_RENDER_TOOLBAR_ITEM = "kuusi-open-render";

/**
 * The source editors (stock Notebook, stock file Editor) carry the same unified
 * switcher as the render views: a Markdown/Notebook source segment, the view
 * segments, and the split toggle. The switcher hides itself on files that are
 * not Kuusi workspaces, so it is safe to register on the shared Editor factory.
 *
 * These reuse the toolbar item names the schema already places on those
 * toolbars (`open-mindmap` on Notebook, `kuusi-open-render` on Editor).
 */
export const registerKuusiEditorRenderToolbars = (
  app: JupyterFrontEnd,
  _docManager: IDocumentManager,
  toolbarRegistry: IToolbarWidgetRegistry,
): void => {
  toolbarRegistry.addFactory<NotebookPanel>(
    FACTORY_NOTEBOOK,
    "open-mindmap",
    (panel) => createKuusiRenderViewSwitcher(app, panel, FACTORY_NOTEBOOK),
  );

  toolbarRegistry.addFactory<IDocumentWidget<FileEditor>>(
    FACTORY_EDITOR,
    KUUSI_EDITOR_RENDER_TOOLBAR_ITEM,
    (widget) => createKuusiRenderViewSwitcher(app, widget, FACTORY_EDITOR),
  );
};
