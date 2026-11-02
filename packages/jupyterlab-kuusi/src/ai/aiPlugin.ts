// Kuusi AI — plugin registration (view layer). Opens chats as `.agent` documents
// (create/save/reopen), gated behind the experimental "Kuusi AI chat" setting.

import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin,
} from "@jupyterlab/application";
import { ICommandPalette } from "@jupyterlab/apputils";
import { IDocumentManager } from "@jupyterlab/docmanager";
import {
  ABCWidgetFactory,
  Base64ModelFactory,
  DocumentRegistry,
  DocumentWidget,
  IDocumentWidget,
} from "@jupyterlab/docregistry";
import { IDefaultFileBrowser } from "@jupyterlab/filebrowser";
import { IEditorTracker } from "@jupyterlab/fileeditor";
import { ILauncher } from "@jupyterlab/launcher";
import { INotebookTracker } from "@jupyterlab/notebook";
import { IRenderMimeRegistry } from "@jupyterlab/rendermime";
import {
  ToolbarButton,
  addIcon,
  saveIcon,
  settingsIcon,
} from "@jupyterlab/ui-components";
import { CommandRegistry } from "@lumino/commands";
import { IDisposable } from "@lumino/disposable";
import { Widget } from "@lumino/widgets";
import { AI_BACKENDS } from "./aiBackends";

import { ActiveDocTracker } from "./view/blockInsert";
import { KuusiChatWidget } from "./view/kuusiChatWidget";
import { getAiChatEnabled, onAiChatEnabledChanged } from "./aiEnabled";
import { aiChatIcon } from "./aiIcon";
import { OPEN_DEFAULT_OPENERS_SETTINGS_COMMAND } from "../defaultOpeners/constants";

const OPEN_COMMAND = "kuusi-ai:open";
const FILE_TYPE = "kuusi-agent";
const FACTORY_NAME = "Kuusi AI Chat";

/** Opens a `.agent` file as a KuusiChatWidget; the session (server) owns the ZIP,
 * so the base64 model is loaded but unused (we never mark it dirty). */
class KuusiChatFactory extends ABCWidgetFactory<IDocumentWidget<KuusiChatWidget>> {
  constructor(
    options: DocumentRegistry.IWidgetFactoryOptions,
    private readonly _docTracker: ActiveDocTracker,
    private readonly _commands: CommandRegistry,
    private readonly _rendermime: IRenderMimeRegistry,
  ) {
    super(options);
  }

  protected createNewWidget(
    context: DocumentRegistry.Context,
  ): IDocumentWidget<KuusiChatWidget> {
    const content = new KuusiChatWidget({
      docTracker: this._docTracker,
      rendermime: this._rendermime,
      agentPath: context.path,
      title: context.path.split("/").pop(),
    });
    const widget = new DocumentWidget({ content, context });
    widget.title.icon = aiChatIcon;

    const commands = this._commands;
    widget.toolbar.addItem(
      "kuusiNew",
      new ToolbarButton({
        icon: addIcon,
        label: "New",
        tooltip: "Start a new chat",
        onClick: () => void commands.execute(OPEN_COMMAND),
      }),
    );
    widget.toolbar.addItem("kuusiBackend", makeBackendPicker(content));
    widget.toolbar.addItem(
      "kuusiSave",
      new ToolbarButton({
        icon: saveIcon,
        tooltip: "Save this conversation to its .agent file",
        onClick: () => content.save(),
      }),
    );
    widget.toolbar.addItem(
      "kuusiSettings",
      new ToolbarButton({
        icon: settingsIcon,
        tooltip: "Open Kuusi settings",
        onClick: () => void commands.execute(OPEN_DEFAULT_OPENERS_SETTINGS_COMMAND),
      }),
    );
    return widget;
  }
}

/** A toolbar `<select>` that switches this chat's ACP backend (Claude / Cursor …).
 * The chosen backend is per-chat; it does not change the global default setting. */
function makeBackendPicker(content: KuusiChatWidget): Widget {
  const w = new Widget();
  w.addClass("jp-KuusiAi-backendPicker");
  const select = document.createElement("select");
  select.title = "Switch the AI agent for this chat";
  for (const b of AI_BACKENDS) {
    const opt = document.createElement("option");
    opt.value = b.id;
    opt.textContent = b.label;
    select.append(opt);
  }
  select.value = content.backend;
  select.addEventListener("change", () => content.switchBackend(select.value));
  w.node.append(select);
  return w;
}

const aiPlugin: JupyterFrontEndPlugin<void> = {
  id: "jupyterlab-kuusi:ai",
  description:
    "Kuusi AI — chat with Claude (via ACP), insert replies block-by-block, saved as .agent (experimental).",
  autoStart: true,
  requires: [INotebookTracker, IDocumentManager, IRenderMimeRegistry],
  optional: [IEditorTracker, ILauncher, ICommandPalette, IDefaultFileBrowser],
  activate: (
    app: JupyterFrontEnd,
    notebookTracker: INotebookTracker,
    docManager: IDocumentManager,
    rendermime: IRenderMimeRegistry,
    editorTracker: IEditorTracker | null,
    launcher: ILauncher | null,
    palette: ICommandPalette | null,
    fileBrowser: IDefaultFileBrowser | null,
  ) => {
    const docTracker = new ActiveDocTracker(app, notebookTracker, editorTracker);

    // Register the `.agent` document type + factory (double-click reopens a chat).
    if (!app.docRegistry.getModelFactory("base64")) {
      app.docRegistry.addModelFactory(new Base64ModelFactory());
    }
    app.docRegistry.addFileType({
      name: FILE_TYPE,
      displayName: "Kuusi AI Chat",
      extensions: [".agent"],
      fileFormat: "base64",
      contentType: "file",
      icon: aiChatIcon,
    });
    const factory = new KuusiChatFactory(
      {
        name: FACTORY_NAME,
        fileTypes: [FILE_TYPE],
        defaultFor: [FILE_TYPE],
        modelName: "base64",
      },
      docTracker,
      app.commands,
      rendermime,
    );
    app.docRegistry.addWidgetFactory(factory);

    // "New chat" command — creates a <name>.agent and opens it.
    app.commands.addCommand(OPEN_COMMAND, {
      label: "Kuusi AI Chat",
      caption: "Start a new Kuusi AI chat (experimental)",
      icon: aiChatIcon,
      isEnabled: () => getAiChatEnabled(),
      execute: async () => {
        const cwd = fileBrowser?.model.path ?? "";
        const model = await app.serviceManager.contents.newUntitled({
          path: cwd,
          type: "file",
          ext: ".agent",
        });
        docManager.openOrReveal(model.path, FACTORY_NAME);
      },
    });

    // Add/remove the Launcher tile and palette item as the setting toggles.
    let entries: IDisposable[] = [];
    const syncEntries = (): void => {
      const show = getAiChatEnabled();
      if (show && entries.length === 0) {
        if (launcher) {
          entries.push(launcher.add({ command: OPEN_COMMAND, category: "Kuusi", rank: 30 }));
        }
        if (palette) {
          entries.push(palette.addItem({ command: OPEN_COMMAND, category: "Kuusi" }));
        }
      } else if (!show && entries.length > 0) {
        entries.forEach((e) => e.dispose());
        entries = [];
      }
    };
    syncEntries();
    onAiChatEnabledChanged(syncEntries);

    console.info("jupyterlab-kuusi: AI plugin activated");
  },
};

export default aiPlugin;
