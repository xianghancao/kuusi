import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin,
} from "@jupyterlab/application";
import { IDocumentManager } from "@jupyterlab/docmanager";
import { IDefaultFileBrowser } from "@jupyterlab/filebrowser";
import { ILauncher } from "@jupyterlab/launcher";
import { IDisposable } from "@lumino/disposable";
import {
  OPEN_DEFAULT_OPENERS_SETTINGS_COMMAND,
} from "./defaultOpeners/constants";
import { openKuusiSplitWorkspace } from "./kuusiSplitWorkspace";
import { kuusiBrandIcon } from "./kuusiIcon";
import {
  kuusiLauncherMarkdownIcon,
  kuusiLauncherNotebookIcon,
} from "./launcherIcons";
import { createKuusiMindMapMarkdown } from "./mindMapMarkdown";
import { createKuusiMindMapNotebook } from "./mindMapNotebook";
import type { KuusiRenderViewId } from "./kuusiRenderViews";
import { getRenderViewOrder, isRenderViewEnabled } from "./renderViewOrder";

const PLUGIN_ID = "jupyterlab-kuusi:launcher";

const LAUNCHER_CATEGORY = "Kuusi";

/** Kuusi section sits directly under Notebook; see launcher order rules in `style/index.css`. */
const LAUNCHER_CATEGORY_RANK = 0;

/** Supplies the Kuusi section header icon (first tile, visually collapsed). */
export const LAUNCHER_SECTION_COMMAND = "jupyterlab-kuusi:launcher-section";

export const LAUNCHER_NOTEBOOK_COMMAND = "jupyterlab-kuusi:launcher-notebook";
export const LAUNCHER_MARKDOWN_COMMAND = "jupyterlab-kuusi:launcher-markdown";

const launcherDirectory = (fileBrowser: IDefaultFileBrowser | null): string =>
  fileBrowser?.model.path ?? "";

/** The Kuusi view a new document opens in: the first enabled view (viewOrder),
 * else Mind Map. The view is switchable afterwards via the Kuusi View toolbar. */
const defaultView = (): KuusiRenderViewId =>
  getRenderViewOrder().find((view) => isRenderViewEnabled(view)) ?? "mindmap";

/** Place Kuusi section immediately after the built-in Notebook row (DOM fallback). */
const placeKuusiLauncherAfterNotebook = (): void => {
  const content = document.querySelector(".jp-Launcher-content");
  if (!content) {
    return;
  }

  const kuusiSection = content.querySelector(
    `.jp-Launcher-section:has(.jp-LauncherCard[data-category="${LAUNCHER_CATEGORY}"])`,
  );
  const notebookSection = content.querySelector(
    '.jp-Launcher-section:has(.jp-LauncherCard[data-category="Notebook"])',
  );

  if (!kuusiSection || !notebookSection || kuusiSection === notebookSection) {
    return;
  }

  if (notebookSection.nextElementSibling === kuusiSection) {
    return;
  }

  notebookSection.insertAdjacentElement("afterend", kuusiSection);
};

const registerLauncherCommands = (
  app: JupyterFrontEnd,
  docManager: IDocumentManager,
  fileBrowser: IDefaultFileBrowser | null,
): void => {
  if (!app.commands.hasCommand(LAUNCHER_SECTION_COMMAND)) {
    app.commands.addCommand(LAUNCHER_SECTION_COMMAND, {
      label: "Kuusi",
      caption: "Kuusi",
      icon: kuusiBrandIcon,
      execute: () => undefined,
    });
  }

  if (!app.commands.hasCommand(LAUNCHER_NOTEBOOK_COMMAND)) {
    app.commands.addCommand(LAUNCHER_NOTEBOOK_COMMAND, {
      label: "Notebook",
      caption: "Create a notebook and open it in Kuusi beside the editor",
      // Kuusi stroke icon (currentColor) so the launcher CSS can tint it brand green.
      icon: kuusiLauncherNotebookIcon,
      execute: async () => {
        const path = await createKuusiMindMapNotebook(
          docManager,
          launcherDirectory(fileBrowser),
        );
        openKuusiSplitWorkspace(app, docManager, path, defaultView());
      },
    });
  }

  if (!app.commands.hasCommand(LAUNCHER_MARKDOWN_COMMAND)) {
    app.commands.addCommand(LAUNCHER_MARKDOWN_COMMAND, {
      label: "Markdown",
      caption: "Create a Markdown file and open it in Kuusi beside the editor",
      icon: kuusiLauncherMarkdownIcon,
      execute: async () => {
        const path = await createKuusiMindMapMarkdown(
          docManager,
          launcherDirectory(fileBrowser),
        );
        openKuusiSplitWorkspace(app, docManager, path, defaultView());
      },
    });
  }
};

const launcherPlugin: JupyterFrontEndPlugin<void> = {
  id: PLUGIN_ID,
  description: "Kuusi items in the JupyterLab Launcher.",
  autoStart: true,
  requires: [ILauncher, IDocumentManager],
  optional: [IDefaultFileBrowser],
  activate: (
    app: JupyterFrontEnd,
    launcher: ILauncher,
    docManager: IDocumentManager,
    fileBrowser: IDefaultFileBrowser | null,
  ) => {
    registerLauncherCommands(app, docManager, fileBrowser);

    let mounted = false;
    const disposables: IDisposable[] = [];

    const mountLauncherItems = (): void => {
      if (mounted) {
        return;
      }
      mounted = true;

      // Document-type-centric: Notebook / Markdown (open in Kuusi, view switched
      // in the toolbar), then AI Agent (added by the AI plugin at rank 30 when
      // enabled), then Settings. The section header tile is CSS-collapsed.
      const tiles: ReadonlyArray<{ command: string; rank: number }> = [
        { command: LAUNCHER_SECTION_COMMAND, rank: -100 },
        { command: LAUNCHER_NOTEBOOK_COMMAND, rank: 10 },
        { command: LAUNCHER_MARKDOWN_COMMAND, rank: 11 },
        { command: OPEN_DEFAULT_OPENERS_SETTINGS_COMMAND, rank: 34 },
      ];

      for (const tile of tiles) {
        disposables.push(
          launcher.add({
            command: tile.command,
            category: LAUNCHER_CATEGORY,
            categoryRank: LAUNCHER_CATEGORY_RANK,
            rank: tile.rank,
          }),
        );
      }

      requestAnimationFrame(() => {
        placeKuusiLauncherAfterNotebook();
      });
    };

    // Register once default-openers (and its settings command) have activated.
    void app.restored.then(mountLauncherItems);

    const syncKuusiLauncherPlacement = (): void => {
      placeKuusiLauncherAfterNotebook();
    };
    app.shell.currentChanged?.connect(syncKuusiLauncherPlacement);
    disposables.push({
      dispose: () => {
        app.shell.currentChanged?.disconnect(syncKuusiLauncherPlacement);
      },
      get isDisposed() {
        return false;
      },
    });

    console.info("jupyterlab-kuusi: Launcher entries activated");
  },
};

export default launcherPlugin;
