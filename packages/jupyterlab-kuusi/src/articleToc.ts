/**
 * Render-view toolbar: an "Outline" button listing the document's headings,
 * click to jump — same trigger-pill + portaled-menu chrome as the Export/Sync
 * buttons beside it (renderExportButton.ts), on the render-view toolbar next
 * to the view switcher. Every view has one and they are all this widget: the
 * menu is outlineMenuList.ts, and what differs per view — its headings, the
 * current one, how to go to one — is a provider (outlineProviders.ts).
 * An icon at the far left of the toolbar, like the one on the Notebook and
 * Editor toolbars (editorOutlineButton.ts).
 */
import type { IToolbarWidgetRegistry } from "@jupyterlab/apputils";
import type { IDocumentWidget } from "@jupyterlab/docregistry";
import type { Message } from "@lumino/messaging";
import { tocIcon } from "@jupyterlab/ui-components";
import { Widget } from "@lumino/widgets";

import { CellsDocumentWidget } from "./cellsWidget";
import { closeKuusiDropdownMenus, openKuusiDropdownMenu } from "./formatToolbar";
import { createKuusiTranslator, type KuusiTranslator } from "./kuusiI18n";
import {
  beginOutlineSession,
  closeOutlineMenu,
  createOutlineMenuState,
  disposeOutlineMenu,
  renderOutlineMenuList,
  suspendOutlineMenu,
} from "./outlineMenuList";
import { OUTLINE_FACTORIES, createOutlineProvider } from "./outlineProviders";
import { hasToolbarItem, toolbarItem } from "./documentToolbarItem";

export const KUUSI_ARTICLE_OUTLINE_TOOLBAR_ITEM = "kuusi-article-outline";

/** Icon trigger + portaled menu. */
class ViewOutlineToolbarWidget extends Widget {
  private menu: HTMLElement;

  /** Depth, numbering … — what the outline remembers between openings. */
  private state = createOutlineMenuState();

  /** Where the reader was when the button was pressed. Pressing a toolbar
   * button can re-flow a view and move it a moment later (Article scrolls
   * elsewhere), so reading the position only when the menu opens could report
   * the wrong heading. undefined = not pressed with a pointer. */
  private pressedAt: number | null | undefined;

  constructor(
    private widget: IDocumentWidget,
    private factoryName: string,
    private t: KuusiTranslator,
  ) {
    super();
    // Icon-only, same chrome as the Outline button on the Notebook / Editor
    // toolbars (editorOutlineButton.ts), so every view's Outline looks alike.
    this.addClass("jp-KuusiOutlineButton");

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "jp-KuusiOutlineButton-trigger";
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-label", t.sidebarOutline());
    trigger.title = t.sidebarOutline();
    tocIcon.render(trigger);

    this.menu = document.createElement("div");
    this.menu.className =
      "jp-KuusiFormatDropdown-menu jp-KuusiFormatDropdown-menu--fixed jp-KuusiFormatDropdown-menu-wide jp-KuusiArticleTocMenu";
    this.menu.setAttribute("role", "menu");
    this.menu.setAttribute("aria-label", t.sidebarOutline());
    this.menu.dataset.kuusiPortal = "true";

    trigger.addEventListener("pointerdown", () => {
      this.pressedAt =
        createOutlineProvider(this.widget, this.factoryName)?.().current() ?? null;
      window.setTimeout(() => {
        this.pressedAt = undefined;
      }, 1000);
    });

    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      if (this.menu.classList.contains("is-open")) {
        closeOutlineMenu(this.menu, this.node);
        return;
      }

      closeKuusiDropdownMenus(this.node);
      beginOutlineSession(this.state);
      const locate = this._buildMenu();
      openKuusiDropdownMenu(this.menu, this.node);
      // After the menu is shown and sized (openKuusiDropdownMenu lays it out
      // over two animation frames), so its rows have real positions.
      requestAnimationFrame(() => requestAnimationFrame(locate));
    });

    const dropdown = document.createElement("div");
    dropdown.className = "jp-KuusiFormatDropdown jp-KuusiOutlineButton-dropdown";
    dropdown.append(trigger, this.menu);
    this.node.appendChild(dropdown);
  }

  protected onAfterHide(msg: Message): void {
    super.onAfterHide(msg);
    suspendOutlineMenu(this.menu, true);
  }

  protected onAfterShow(msg: Message): void {
    super.onAfterShow(msg);
    suspendOutlineMenu(this.menu, false);
  }

  dispose(): void {
    disposeOutlineMenu(this.menu);
    super.dispose();
  }

  private _buildMenu(): () => void {
    const provider = createOutlineProvider(this.widget, this.factoryName);
    const snapshot = provider?.() ?? {
      headings: [],
      current: () => null,
      jump: () => undefined,
    };
    const pressedAt = this.pressedAt;
    this.pressedAt = undefined;

    return renderOutlineMenuList({
      menu: this.menu,
      t: this.t,
      headings: snapshot.headings,
      state: this.state,
      currentIndex: () => (pressedAt !== undefined ? pressedAt : snapshot.current()),
      onPick: (heading) => {
        snapshot.jump(snapshot.headings.indexOf(heading));
      },
      onClose: () => {
        closeOutlineMenu(this.menu, this.node);
      },
    });
  }
}

const createViewOutline = (
  widget: IDocumentWidget,
  factoryName: string,
): Widget =>
  toolbarItem(
    widget,
    KUUSI_ARTICLE_OUTLINE_TOOLBAR_ITEM,
    () =>
      new ViewOutlineToolbarWidget(widget, factoryName, createKuusiTranslator()),
  );

/** Register the factory so the toolbar item resolves by name (settings,
 * overflow re-homing). Placement itself is `ensureKuusiArticleOutlineOnToolbar`. */
export const registerKuusiArticleOutlineToolbars = (
  toolbarRegistry: IToolbarWidgetRegistry,
): void => {
  OUTLINE_FACTORIES.forEach((factoryName) => {
    toolbarRegistry.addFactory<IDocumentWidget>(
      factoryName,
      KUUSI_ARTICLE_OUTLINE_TOOLBAR_ITEM,
      (widget) =>
        createViewOutline(widget, factoryName),
    );
  });
};

/** Insert at the far left of the toolbar, before the view switcher — a
 * no-op for a factory that is not one of the render views. */
export const ensureKuusiArticleOutlineOnToolbar = (
  widget: IDocumentWidget,
  factoryName: string,
): void => {
  if (!OUTLINE_FACTORIES.has(factoryName)) {
    return;
  }

  const names = Array.from(widget.toolbar.names());

  if (
    names.includes(KUUSI_ARTICLE_OUTLINE_TOOLBAR_ITEM) ||
    hasToolbarItem(widget, KUUSI_ARTICLE_OUTLINE_TOOLBAR_ITEM)
  ) {
    return;
  }

  widget.toolbar.insertItem(
    0,
    KUUSI_ARTICLE_OUTLINE_TOOLBAR_ITEM,
    createViewOutline(widget, factoryName),
  );

  // Cells: its "Number cells" button sits right beside Outline.
  if (widget instanceof CellsDocumentWidget) {
    widget.ensureNumberingButton(1);
  }
};
