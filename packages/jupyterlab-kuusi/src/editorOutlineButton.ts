/**
 * "Outline" toolbar button on the source editors themselves (classic
 * Notebook, the plain Markdown file Editor) — not the rendered Kuusi views,
 * which get their own copy in articleToc.ts. Click a heading to jump to its
 * cell (Notebook) or its line (Editor), reusing the same outline builder as
 * Mind Map (`buildNotebookOutline`) so all three agree on what is a heading.
 */
import { PathExt } from "@jupyterlab/coreutils";
import type { IToolbarWidgetRegistry } from "@jupyterlab/apputils";
import type { IDocumentWidget } from "@jupyterlab/docregistry";
import type { FileEditor } from "@jupyterlab/fileeditor";
import type { NotebookPanel } from "@jupyterlab/notebook";
import { tocIcon } from "@jupyterlab/ui-components";
import type { Message } from "@lumino/messaging";
import { Widget } from "@lumino/widgets";
import { buildNotebookOutline } from "kuusi-kernel";

import { FACTORY_EDITOR, FACTORY_NOTEBOOK } from "./defaultOpeners/constants";
import { closeKuusiDropdownMenus, openKuusiDropdownMenu } from "./formatToolbar";
import { createKuusiTranslator, type KuusiTranslator } from "./kuusiI18n";
import { snapshotNotebookCells } from "./notebookCells";
import { flattenOutline } from "./outlineProviders";
import {
  beginOutlineSession,
  closeOutlineMenu,
  createOutlineMenuState,
  disposeOutlineMenu,
  renderOutlineMenuList,
  suspendOutlineMenu,
  type OutlineMenuHeading,
} from "./outlineMenuList";
import { markdownHeadings } from "./outlineHeadings";
import { headingAtPosition } from "./outlineModel";

/** Shared chrome: trigger button + portaled menu, filled by `buildMenu` on open. */
abstract class EditorOutlineWidget extends Widget {
  protected menu: HTMLElement;

  /** Depth, numbering … — what the outline remembers between openings. */
  protected state = createOutlineMenuState();

  protected t: KuusiTranslator;

  private trigger: HTMLButtonElement;

  constructor(t: KuusiTranslator) {
    super();
    this.t = t;
    // Unlike the Article/Markdown render view's own Outline (articleToc.ts,
    // a pill matching the Kuusi Export/Sync buttons beside it there), this
    // one sits among genuinely native toolbar buttons (Save, Run, Restart …)
    // on the classic Notebook / plain Editor toolbar, so it must look like
    // one of them: icon-only, same chrome as `jp-ToolbarButtonComponent`.
    this.addClass("jp-KuusiOutlineButton");

    this.trigger = document.createElement("button");
    this.trigger.type = "button";
    this.trigger.className = "jp-KuusiOutlineButton-trigger";
    this.trigger.setAttribute("aria-haspopup", "menu");
    this.trigger.setAttribute("aria-label", t.sidebarOutline());
    this.trigger.title = t.sidebarOutline();
    tocIcon.render(this.trigger);

    this.menu = document.createElement("div");
    this.menu.className =
      "jp-KuusiFormatDropdown-menu jp-KuusiFormatDropdown-menu--fixed jp-KuusiEditorOutline-menu";
    this.menu.setAttribute("role", "menu");
    this.menu.setAttribute("aria-label", t.sidebarOutline());
    this.menu.dataset.kuusiPortal = "true";

    this.trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      if (this.menu.classList.contains("is-open")) {
        closeOutlineMenu(this.menu, this.node);
        return;
      }

      closeKuusiDropdownMenus(this.node);
      beginOutlineSession(this.state);
      const locate = this.buildMenu();
      openKuusiDropdownMenu(this.menu, this.node);
      // After the menu is shown and sized (openKuusiDropdownMenu lays it out
      // over two animation frames), so its rows have real positions.
      requestAnimationFrame(() => requestAnimationFrame(locate));
    });

    const dropdown = document.createElement("div");
    dropdown.className = "jp-KuusiFormatDropdown jp-KuusiOutlineButton-dropdown";
    dropdown.append(this.trigger, this.menu);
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

  /** `currentIndex`: the heading the cursor is in (index into `headings`). */
  protected renderHeadings<H extends OutlineMenuHeading>(
    headings: H[],
    currentIndex: () => number | null,
    onPick: (heading: H) => void,
  ): () => void {
    return renderOutlineMenuList({
      menu: this.menu,
      t: this.t,
      headings,
      state: this.state,
      currentIndex,
      onPick,
      onClose: () => {
        closeOutlineMenu(this.menu, this.node);
      },
    });
  }

  /** Builds the menu's content; returns the `locate` to run once it is open. */
  protected abstract buildMenu(): () => void;
}

class NotebookOutlineWidget extends EditorOutlineWidget {
  constructor(private panel: NotebookPanel, t: KuusiTranslator) {
    super(t);
  }

  protected buildMenu(): () => void {
    const model = this.panel.content.model;
    const headings = model
      ? flattenOutline(buildNotebookOutline(snapshotNotebookCells(model)))
      : [];
    const current = (): number | null =>
      headingAtPosition(
        headings.map((heading) => heading.cellIndex),
        this.panel.content.activeCellIndex,
      );

    return this.renderHeadings(headings, current, (heading) => {
      this.panel.content.activeCellIndex = heading.cellIndex;
      void this.panel.content.scrollToItem?.(heading.cellIndex, "smart");
    });
  }
}

class MarkdownEditorOutlineWidget extends EditorOutlineWidget {
  constructor(
    private widget: IDocumentWidget<FileEditor>,
    t: KuusiTranslator,
  ) {
    super(t);

    const updateVisibility = (): void => {
      this.setHidden(PathExt.extname(widget.context.path).toLowerCase() !== ".md");
    };
    updateVisibility();
    widget.context.pathChanged.connect(updateVisibility);
  }

  protected buildMenu(): () => void {
    const editor = this.widget.content.editor;
    // The same scan every other view's outline uses, so they list the same
    // headings (the Mind Map split would add a synthetic root if there is no H1).
    const headings = markdownHeadings(editor.model.sharedModel.getSource());
    const current = (): number | null =>
      headingAtPosition(
        headings.map((heading) => heading.line),
        editor.getCursorPosition().line,
      );

    return this.renderHeadings(headings, current, (heading) => {
      const position = { line: heading.line, column: 0 };
      editor.setCursorPosition(position);
      editor.revealPosition(position);
      editor.focus();
    });
  }
}

/** Matches the toolbar item name in schema/plugin.json's "Notebook"/"Editor" entries. */
export const KUUSI_OUTLINE_TOOLBAR_ITEM = "kuusi-outline";

/** Register the Outline button on the classic Notebook and plain Editor toolbars. */
export const registerKuusiEditorOutlineToolbars = (
  toolbarRegistry: IToolbarWidgetRegistry,
): void => {
  toolbarRegistry.addFactory<NotebookPanel>(
    FACTORY_NOTEBOOK,
    KUUSI_OUTLINE_TOOLBAR_ITEM,
    (panel) => new NotebookOutlineWidget(panel, createKuusiTranslator()),
  );

  toolbarRegistry.addFactory<IDocumentWidget<FileEditor>>(
    FACTORY_EDITOR,
    KUUSI_OUTLINE_TOOLBAR_ITEM,
    (widget) => new MarkdownEditorOutlineWidget(widget, createKuusiTranslator()),
  );
};
