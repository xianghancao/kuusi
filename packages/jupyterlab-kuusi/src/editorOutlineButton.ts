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
import { Widget } from "@lumino/widgets";
import {
  buildNotebookOutline,
  markdownCellStartLines,
  markdownDocumentToCells,
  type OutlineNode,
} from "kuusi-kernel";

import { FACTORY_EDITOR, FACTORY_NOTEBOOK } from "./defaultOpeners/constants";
import { closeKuusiDropdownMenus, openKuusiDropdownMenu } from "./formatToolbar";
import { createKuusiTranslator, type KuusiTranslator } from "./kuusiI18n";
import { snapshotNotebookCells } from "./notebookCells";

type FlatHeading = { title: string; level: number; cellIndex: number };

const flattenOutline = (node: OutlineNode, out: FlatHeading[] = []): FlatHeading[] => {
  for (const child of node.children) {
    if (child.headingLevel !== null && child.cellIndex !== null) {
      out.push({ title: child.title, level: child.headingLevel, cellIndex: child.cellIndex });
    }
    flattenOutline(child, out);
  }
  return out;
};

/** Shared chrome: trigger button + portaled menu, filled by `buildMenu` on open. */
abstract class EditorOutlineWidget extends Widget {
  protected menu: HTMLElement;

  private trigger: HTMLButtonElement;

  constructor(t: KuusiTranslator) {
    super();
    // Same pill-button-opens-a-portaled-menu chrome as the Export/Sync
    // buttons beside it on these same toolbars (renderExportButton.ts).
    this.addClass("jp-KuusiRenderExport");

    this.trigger = document.createElement("button");
    this.trigger.type = "button";
    this.trigger.className = "jp-KuusiRenderExport-trigger";
    this.trigger.setAttribute("aria-haspopup", "menu");
    this.trigger.setAttribute("aria-label", t.sidebarOutline());
    this.trigger.title = t.sidebarOutline();
    this.trigger.textContent = t.sidebarOutline();

    this.menu = document.createElement("div");
    this.menu.className =
      "jp-KuusiFormatDropdown-menu jp-KuusiFormatDropdown-menu--fixed jp-KuusiEditorOutline-menu";
    this.menu.setAttribute("role", "menu");
    this.menu.setAttribute("aria-label", t.sidebarOutline());
    this.menu.dataset.kuusiPortal = "true";

    this.trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const isOpen = this.menu.classList.contains("is-open");
      closeKuusiDropdownMenus(this.node);

      if (!isOpen) {
        this.buildMenu();
        openKuusiDropdownMenu(this.menu, this.node);
      }
    });

    const dropdown = document.createElement("div");
    dropdown.className = "jp-KuusiFormatDropdown jp-KuusiRenderExport-dropdown";
    dropdown.append(this.trigger, this.menu);
    this.node.appendChild(dropdown);
  }

  protected renderHeadings(
    t: KuusiTranslator,
    headings: FlatHeading[],
    onPick: (heading: FlatHeading) => void,
  ): void {
    this.menu.replaceChildren();

    if (headings.length === 0) {
      const empty = document.createElement("div");
      empty.className = "jp-KuusiArticle-sidebarEmpty";
      empty.textContent = t.sidebarNoHeadings();
      this.menu.appendChild(empty);
      return;
    }

    const top = Math.min(...headings.map((h) => h.level));

    headings.forEach((heading) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "jp-KuusiFormatDropdown-item";
      row.setAttribute("role", "menuitem");
      row.style.paddingLeft = `${10 + (heading.level - top) * 14}px`;
      row.textContent = heading.title;
      row.title = heading.title;
      row.addEventListener("click", (event) => {
        event.stopPropagation();
        closeKuusiDropdownMenus(this.node);
        onPick(heading);
      });
      this.menu.appendChild(row);
    });
  }

  protected abstract buildMenu(): void;
}

class NotebookOutlineWidget extends EditorOutlineWidget {
  constructor(
    private panel: NotebookPanel,
    private t: KuusiTranslator,
  ) {
    super(t);
  }

  protected buildMenu(): void {
    const model = this.panel.content.model;
    const headings = model
      ? flattenOutline(buildNotebookOutline(snapshotNotebookCells(model)))
      : [];

    this.renderHeadings(this.t, headings, (heading) => {
      this.panel.content.activeCellIndex = heading.cellIndex;
      void this.panel.content.scrollToItem?.(heading.cellIndex, "smart");
    });
  }
}

class MarkdownEditorOutlineWidget extends EditorOutlineWidget {
  constructor(
    private widget: IDocumentWidget<FileEditor>,
    private t: KuusiTranslator,
  ) {
    super(t);

    const updateVisibility = (): void => {
      this.setHidden(PathExt.extname(widget.context.path).toLowerCase() !== ".md");
    };
    updateVisibility();
    widget.context.pathChanged.connect(updateVisibility);
  }

  protected buildMenu(): void {
    const editor = this.widget.content.editor;
    const source = editor.model.sharedModel.getSource();
    const cells = markdownDocumentToCells(source);
    const headings = flattenOutline(buildNotebookOutline(cells));
    const starts = markdownCellStartLines(source);

    this.renderHeadings(this.t, headings, (heading) => {
      const position = { line: starts[heading.cellIndex] ?? 0, column: 0 };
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
