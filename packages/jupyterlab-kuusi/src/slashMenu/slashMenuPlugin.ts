import type {
  JupyterFrontEnd,
  JupyterFrontEndPlugin,
} from "@jupyterlab/application";
import {
  EditorExtensionRegistry,
  IEditorExtensionRegistry,
} from "@jupyterlab/codemirror";

import { createSlashMenuExtension } from "./slashMenu";

const slashMenuPlugin: JupyterFrontEndPlugin<void> = {
  id: "jupyterlab-kuusi:slash-menu",
  description:
    'Type "/" at the start of a line in a Markdown editor to insert headings, lists, tables, code and more.',
  autoStart: true,
  requires: [IEditorExtensionRegistry],
  activate: (_app: JupyterFrontEnd, registry: IEditorExtensionRegistry) => {
    registry.addExtension({
      name: "jupyterlab-kuusi:slash-menu",
      // Attached to every editor; the extension itself only acts in Markdown, because
      // the editor's language is not always known when it is created.
      factory: () =>
        EditorExtensionRegistry.createImmutableExtension(
          createSlashMenuExtension(),
        ),
    });
  },
};

export default slashMenuPlugin;
