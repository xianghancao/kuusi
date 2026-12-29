// Kuusi AI — plugin registration (view layer). Opens chats as `.agent` documents
// (create/save/reopen), gated behind the experimental "Kuusi AI Agent" setting.

import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin,
} from "@jupyterlab/application";
import { ICommandPalette } from "@jupyterlab/apputils";
import { IDocumentManager } from "@jupyterlab/docmanager";
import {
  ABCWidgetFactory,
  DocumentModel,
  DocumentRegistry,
  DocumentWidget,
  IDocumentWidget,
} from "@jupyterlab/docregistry";
import { IDefaultFileBrowser } from "@jupyterlab/filebrowser";
import { IEditorTracker } from "@jupyterlab/fileeditor";
import { ILauncher } from "@jupyterlab/launcher";
import { INotebookTracker } from "@jupyterlab/notebook";
import { IRenderMimeRegistry, RenderMimeRegistry } from "@jupyterlab/rendermime";
import {
  Toolbar,
  ToolbarButton,
  addIcon,
  saveIcon,
  searchIcon,
  settingsIcon,
  tocIcon,
} from "@jupyterlab/ui-components";
import { CommandRegistry } from "@lumino/commands";
import { IDisposable } from "@lumino/disposable";

import { ActiveDocTracker } from "./view/blockInsert";
import { KuusiChatWidget } from "./view/kuusiChatWidget";
import {
  AGENT_GUIDE_COMMAND,
  openAgentGuide,
} from "./view/aiAgentGuide";
import { getAiChatEnabled, onAiChatEnabledChanged } from "./aiEnabled";
import { aiChatIcon, aiGuideIcon, aiSplitIcon } from "./aiIcon";
import { OPEN_DEFAULT_OPENERS_SETTINGS_COMMAND } from "../defaultOpeners/constants";
import { hostActions } from "../hostActions";

const OPEN_COMMAND = "kuusi-ai:open";
const FILE_TYPE = "kuusi-agent";
const FACTORY_NAME = "Kuusi AI Agent";

/**
 * Document model for `.agent` files. `fileFormat: null` tells JupyterLab not to
 * fetch the ZIP body through the Contents API (that base64 download was unused
 * and left the chat blank for seconds on large/iCloud files). Persistence is
 * entirely via the Kuusi AI websocket `save` / pack path.
 */
class KuusiAgentModelFactory
  implements DocumentRegistry.IModelFactory<DocumentRegistry.ICodeModel>
{
  readonly name = "kuusi-agent";
  readonly contentType = "file";
  readonly fileFormat = null;
  readonly collaborative = false;
  private _disposed = false;

  get isDisposed(): boolean {
    return this._disposed;
  }

  dispose(): void {
    this._disposed = true;
  }

  createNew(
    options?: DocumentRegistry.IModelOptions,
  ): DocumentRegistry.ICodeModel {
    return new DocumentModel({
      languagePreference: options?.languagePreference,
      collaborationEnabled: false,
    });
  }

  preferredLanguage(_path: string): string {
    return "";
  }
}

/** Opens a `.agent` file as a KuusiChatWidget; the session (server) owns the ZIP. */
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
      openAgentGuide: (agentId?: string) => {
        void this._commands.execute(AGENT_GUIDE_COMMAND, {
          agent: agentId,
        });
      },
    });
    const widget = new DocumentWidget({ content, context });
    // A rename in the file browser must reach the server session, or its next
    // autosave recreates a copy under the old name.
    context.pathChanged.connect((_, path) => content.setAgentPath(path));
    widget.addClass("jp-KuusiAi-document");
    widget.title.icon = aiChatIcon;

    const commands = this._commands;

    // `ToolbarButton` toggles its own `pressed` state on every click (meant
    // for real toggle buttons) regardless of whether the caller asked for
    // that — left alone, a plain one-shot action button like these stays
    // visually "pressed in" (aria-pressed="true", inset box-shadow) forever
    // after its first click. Reset it back to false past the action, and
    // blur so mouse-click :focus chrome does not look pressed in either.
    const resetButtonChrome = (button: ToolbarButton): void => {
      button.pressed = false;
      (document.activeElement as HTMLElement | null)?.blur();
    };

    // Icons only, so that all of them fit beside the connection in a narrow
    // panel. The name comes first in each tooltip.
    const newBtn: ToolbarButton = new ToolbarButton({
      icon: addIcon,
      tooltip: "New: start another chat",
      onClick: () => {
        void commands.execute(OPEN_COMMAND);
        resetButtonChrome(newBtn);
      },
    });
    widget.toolbar.addItem("kuusiNew", newBtn);

    const splitBtn: ToolbarButton = new ToolbarButton({
      icon: aiSplitIcon,
      tooltip: "Split: start another chat to the right of this one",
      onClick: () => {
        void commands.execute(OPEN_COMMAND, { splitRightOf: widget.id });
        resetButtonChrome(splitBtn);
      },
    });
    widget.toolbar.addItem("kuusiSplit", splitBtn);

    const saveBtn: ToolbarButton = new ToolbarButton({
      icon: saveIcon,
      tooltip: "Save: write this chat to its .agent file now",
      onClick: () => {
        content.save();
        resetButtonChrome(saveBtn);
      },
    });
    widget.toolbar.addItem("kuusiSave", saveBtn);

    const guideBtn: ToolbarButton = new ToolbarButton({
      icon: aiGuideIcon,
      tooltip: "Guide: how to install Claude, Cursor, Antigravity, Codex, GitHub Copilot, or OpenCode for Kuusi AI",
      onClick: () => {
        void commands.execute(AGENT_GUIDE_COMMAND);
        resetButtonChrome(guideBtn);
      },
    });
    widget.toolbar.addItem("kuusiGuide", guideBtn);

    const searchBtn: ToolbarButton = new ToolbarButton({
      icon: searchIcon,
      tooltip: "Search: find text in this chat",
      onClick: () => {
        content.toggleSearch();
        resetButtonChrome(searchBtn);
      },
    });
    widget.toolbar.addItem("kuusiSearch", searchBtn);

    const outlineBtn: ToolbarButton = new ToolbarButton({
      icon: tocIcon,
      tooltip: "Outline: jump to an earlier prompt of this chat",
      onClick: () => {
        content.toggleOutline();
        resetButtonChrome(outlineBtn);
      },
    });
    widget.toolbar.addItem("kuusiOutline", outlineBtn);

    const settingsBtn: ToolbarButton = new ToolbarButton({
      icon: settingsIcon,
      tooltip: "Settings: open Kuusi Settings",
      onClick: () => {
        void commands.execute(
          OPEN_DEFAULT_OPENERS_SETTINGS_COMMAND,
          // There, this panel is a chat and nothing else.
          hostActions().ai ? { section: "ai" } : {},
        );
        resetButtonChrome(settingsBtn);
      },
    });
    widget.toolbar.addItem("kuusiSettings", settingsBtn);
    // Push Connect / Connected to the far right of the document toolbar.
    widget.toolbar.addItem("kuusiSpacer", Toolbar.createSpacerItem());
    widget.toolbar.addItem("kuusiConnect", content.createConnectToolbarItem());
    return widget;
  }
}

const aiPlugin: JupyterFrontEndPlugin<void> = {
  id: "jupyterlab-kuusi:ai",
  description:
    "Kuusi AI Agent — talk to Claude, Cursor, Antigravity, Codex, GitHub Copilot, or OpenCode (via ACP), insert replies block-by-block, saved as .agent (experimental).",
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
    // fileFormat null → Lab skips Contents body load; Kuusi session reads the ZIP.
    if (!app.docRegistry.getModelFactory("kuusi-agent")) {
      app.docRegistry.addModelFactory(new KuusiAgentModelFactory());
    }
    app.docRegistry.addFileType({
      name: FILE_TYPE,
      displayName: "Kuusi AI Agent",
      extensions: [".agent"],
      fileFormat: null,
      contentType: "file",
      icon: aiChatIcon,
    });
    // The shared registry has no URL resolver, so a reply's relative image path
    // (`figures/plot.png`) would be fetched relative to the page address and 404.
    // The agent runs in the Jupyter root directory, so resolve against that
    // (an empty path = the root) and serve the file through the Contents API.
    const chatRendermime = rendermime.clone({
      resolver: new RenderMimeRegistry.UrlResolver({
        path: "",
        contents: app.serviceManager.contents,
      }),
    });
    const factory = new KuusiChatFactory(
      {
        name: FACTORY_NAME,
        fileTypes: [FILE_TYPE],
        defaultFor: [FILE_TYPE],
        modelName: "kuusi-agent",
      },
      docTracker,
      app.commands,
      chatRendermime,
    );
    app.docRegistry.addWidgetFactory(factory);

    // A host with agents of its own offers them without the setting.
    const available = (): boolean => getAiChatEnabled() || Boolean(hostActions().ai);

    // Launcher / palette: short "AI Agent" label; factory id stays "Kuusi AI Agent".
    app.commands.addCommand(OPEN_COMMAND, {
      label: "AI Agent",
      caption: "Start a new Kuusi AI Agent session (experimental)",
      icon: aiChatIcon,
      isEnabled: () => available(),
      execute: async (args) => {
        const ref = args["splitRightOf"];
        const { ai } = hostActions();
        if (ai) {
          ai.newChat(typeof ref === "string");
          return;
        }
        const cwd = fileBrowser?.model.path ?? "";
        const model = await app.serviceManager.contents.newUntitled({
          path: cwd,
          type: "file",
          ext: ".agent",
        });
        docManager.openOrReveal(
          model.path,
          FACTORY_NAME,
          undefined,
          typeof ref === "string" ? { mode: "split-right", ref } : undefined,
        );
      },
    });

    app.commands.addCommand(AGENT_GUIDE_COMMAND, {
      label: "Add an agent (Kuusi AI)",
      caption: "How to install Claude, Cursor, Antigravity, Codex, GitHub Copilot, or OpenCode for Kuusi AI",
      icon: aiChatIcon,
      isEnabled: () => available(),
      execute: (args) => {
        const agent =
          typeof args["agent"] === "string" ? (args["agent"] as string) : undefined;
        openAgentGuide(app, agent);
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
          entries.push(
            palette.addItem({ command: AGENT_GUIDE_COMMAND, category: "Kuusi" }),
          );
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
