/**
 * Article/Markdown render-view toolbar: an "Outline" button listing the
 * document's headings, click to jump — same trigger-pill + portaled-menu
 * chrome as the Export/Sync buttons beside it (renderExportButton.ts), on
 * the render-view toolbar next to the Article/Mind Map/Slides switcher.
 * Used to live inside the Article capsule's "appearance" cluster instead
 * (articleCapsule.ts); moved here so it is reachable without opening that
 * cluster first. Shares heading extraction and the scroll-to-heading
 * behavior with the print Contents page (articleStructure.ts) and the
 * fullscreen sidebar's own Outline tab (articleSidebar.ts), so all three
 * stay in agreement about what counts as a heading.
 */
import type { IToolbarWidgetRegistry } from "@jupyterlab/apputils";
import type { IDocumentWidget } from "@jupyterlab/docregistry";
import { Widget } from "@lumino/widgets";

import { contentHeadings, headingText, scrollDeskTo } from "./articleStructure";
import {
  FACTORY_KUUSI_NOTEBOOK_ARTICLE,
  FACTORY_MARKDOWN_PREVIEW,
} from "./defaultOpeners/constants";
import { closeKuusiDropdownMenus, openKuusiDropdownMenu } from "./formatToolbar";
import { createKuusiTranslator, type KuusiTranslator } from "./kuusiI18n";
import { KUUSI_RENDER_VIEW_SWITCHER_ITEM } from "./kuusiRenderViewSwitcher";
import { rebuildMenuPreservingState } from "./menuRebuild";
import { renderOutlineMenuList } from "./outlineMenuList";

type Heading = { el: HTMLElement; level: number; title: string };

const headingsIn = (root: HTMLElement): Heading[] => {
  const paper = root.querySelector<HTMLElement>(".jp-KuusiArticle-paper");

  if (!paper) {
    return [];
  }

  return contentHeadings(paper)
    .map((el) => ({
      el,
      level: Number(el.tagName.slice(1)),
      title: headingText(el),
    }))
    .filter((h) => h.title.length > 0);
};

export const KUUSI_ARTICLE_OUTLINE_TOOLBAR_ITEM = "kuusi-article-outline";

const ARTICLE_RENDER_FACTORIES = new Set([
  FACTORY_KUUSI_NOTEBOOK_ARTICLE,
  FACTORY_MARKDOWN_PREVIEW,
]);

/** Trigger pill + portaled menu — same chrome as the Export/Sync buttons on
 * this same toolbar (renderExportButton.ts's `EditorOutlineWidget`-style
 * shell), so the button reads as a sibling of theirs, not a stray capsule
 * pill transplanted onto a plain toolbar. */
class ArticleOutlineToolbarWidget extends Widget {
  private menu: HTMLElement;

  /** How deep the list goes (H1-H6); survives a rebuild while open. */
  private maxLevel = 2;

  constructor(
    private articleRoot: HTMLElement,
    private t: KuusiTranslator,
  ) {
    super();
    this.addClass("jp-KuusiRenderExport");

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "jp-KuusiRenderExport-trigger";
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-label", t.sidebarOutline());
    trigger.title = t.sidebarOutline();
    trigger.textContent = t.sidebarOutline();

    this.menu = document.createElement("div");
    this.menu.className =
      "jp-KuusiFormatDropdown-menu jp-KuusiFormatDropdown-menu--fixed jp-KuusiFormatDropdown-menu-wide jp-KuusiArticleTocMenu";
    this.menu.setAttribute("role", "menu");
    this.menu.setAttribute("aria-label", t.sidebarOutline());
    this.menu.dataset.kuusiPortal = "true";

    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const isOpen = this.menu.classList.contains("is-open");
      closeKuusiDropdownMenus(this.node);

      if (!isOpen) {
        this._buildMenu();
        openKuusiDropdownMenu(this.menu, this.node);
      }
    });

    const dropdown = document.createElement("div");
    dropdown.className = "jp-KuusiFormatDropdown jp-KuusiRenderExport-dropdown";
    dropdown.append(trigger, this.menu);
    this.node.appendChild(dropdown);
  }

  private _buildMenu(): void {
    renderOutlineMenuList(
      this.menu,
      this.t,
      headingsIn(this.articleRoot),
      this.maxLevel,
      (heading) => {
        scrollDeskTo(heading.el);
      },
      (level) => {
        this.maxLevel = level;
        rebuildMenuPreservingState(this.menu, () => this._buildMenu());
      },
      () => {
        closeKuusiDropdownMenus(this.node);
      },
    );
  }
}

/** Register the factory so the toolbar item resolves by name (settings,
 * overflow re-homing). Placement itself is `ensureKuusiArticleOutlineOnToolbar`. */
export const registerKuusiArticleOutlineToolbars = (
  toolbarRegistry: IToolbarWidgetRegistry,
): void => {
  ARTICLE_RENDER_FACTORIES.forEach((factoryName) => {
    toolbarRegistry.addFactory<IDocumentWidget>(
      factoryName,
      KUUSI_ARTICLE_OUTLINE_TOOLBAR_ITEM,
      (widget) => new ArticleOutlineToolbarWidget(widget.node, createKuusiTranslator()),
    );
  });
};

/** Insert right after the render-view switcher, before Export/Sync — a
 * no-op for any factory other than Article's (Mind Map, Book, Slides and
 * Card never had this button and don't get it from this call). */
export const ensureKuusiArticleOutlineOnToolbar = (
  widget: IDocumentWidget,
  factoryName: string,
): void => {
  if (!ARTICLE_RENDER_FACTORIES.has(factoryName)) {
    return;
  }

  const names = Array.from(widget.toolbar.names());

  if (names.includes(KUUSI_ARTICLE_OUTLINE_TOOLBAR_ITEM)) {
    return;
  }

  const switcherIndex = names.indexOf(KUUSI_RENDER_VIEW_SWITCHER_ITEM);
  const index = switcherIndex >= 0 ? switcherIndex + 1 : 1;
  widget.toolbar.insertItem(
    index,
    KUUSI_ARTICLE_OUTLINE_TOOLBAR_ITEM,
    new ArticleOutlineToolbarWidget(widget.node, createKuusiTranslator()),
  );
};
