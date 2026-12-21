// The "/" insert menu as a CodeMirror 6 extension: type "/" at the start of a line
// in a Markdown editor, narrow the list by typing, press Enter (or click) to insert.
// It is registered with JupyterLab's editor extension registry (see slashMenuPlugin.ts),
// so the same menu serves the Markdown editor, notebook cells, and Kuusi's Mind Map
// and Cells views, which all use Jupyter's own cell editors.

import { language } from "@codemirror/language";
import { Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap, ViewPlugin, type ViewUpdate } from "@codemirror/view";

import { getKuusiBundle } from "../kuusiI18n";
import {
  filterSlashItems,
  findSlashTrigger,
  type SlashGroup,
  type SlashItem,
  type SlashTrigger,
} from "./slashItems";

const MENU_CLASS = "jp-KuusiSlashMenu";

/** Whether this editor is currently highlighting Markdown (checked at typing time,
 * since an editor's language can be set after it is created). */
const isMarkdownEditor = (view: EditorView): boolean =>
  view.state.facet(language)?.name === "markdown";

const groupTitle = (group: SlashGroup): string => {
  const t = getKuusiBundle();
  switch (group) {
    case "basic":
      return t.__("Basic");
    case "layout":
      return t.__("Layout");
    case "mathCode":
      return t.__("Math and code");
    case "media":
      return t.__("Media");
  }
};

class SlashMenuPlugin {
  private _menu: HTMLElement | null = null;
  private _items: SlashItem[] = [];
  private _trigger: SlashTrigger | null = null;
  private _index = 0;
  private readonly _onBlur = (): void => {
    // Let a click on the menu land first.
    window.setTimeout(() => {
      if (!this._view.hasFocus) {
        this.close();
      }
    }, 120);
  };

  constructor(private readonly _view: EditorView) {
    _view.contentDOM.addEventListener("blur", this._onBlur);
  }

  get isOpen(): boolean {
    return this._menu !== null;
  }

  update(update: ViewUpdate): void {
    // Open only when the user typed; a programmatic edit (file sync, undo of a
    // different cell) must never pop a menu up.
    const typed = update.transactions.some((tr) => tr.isUserEvent("input"));
    if (!typed && !(this.isOpen && update.selectionSet)) {
      return;
    }
    if (!isMarkdownEditor(update.view)) {
      this.close();
      return;
    }
    const selection = update.state.selection.main;
    if (!selection.empty) {
      this.close();
      return;
    }
    const trigger = findSlashTrigger(update.state.doc.toString(), selection.head);
    if (!trigger) {
      this.close();
      return;
    }
    const t = getKuusiBundle();
    const items = filterSlashItems(trigger.query, (label) => t.__(label));
    if (!items.length) {
      this.close();
      return;
    }
    const sameList =
      this._items.length === items.length &&
      this._items.every((it, i) => it.id === items[i]?.id);
    this._trigger = trigger;
    this._items = items;
    if (!sameList) {
      this._index = 0;
    }
    this._render();
  }

  destroy(): void {
    this._view.contentDOM.removeEventListener("blur", this._onBlur);
    this.close();
  }

  move(delta: number): void {
    if (!this._items.length) {
      return;
    }
    this._index = (this._index + delta + this._items.length) % this._items.length;
    this._render();
  }

  choose(): boolean {
    const item = this._items[this._index];
    if (!item || !this._trigger) {
      return false;
    }
    this._apply(item);
    return true;
  }

  close(): void {
    this._menu?.remove();
    this._menu = null;
    this._items = [];
    this._trigger = null;
    this._index = 0;
  }

  private _apply(item: SlashItem): void {
    const trigger = this._trigger;
    if (!trigger) {
      return;
    }
    const view = this._view;
    const head = view.state.selection.main.head;
    const { text, caret, caretEnd } = item.build();
    this.close();
    view.dispatch({
      changes: { from: trigger.from, to: head, insert: text },
      selection: {
        anchor: trigger.from + caret,
        head: trigger.from + (caretEnd ?? caret),
      },
      userEvent: "input.complete",
      scrollIntoView: true,
    });
    view.focus();
  }

  private _render(): void {
    const t = getKuusiBundle();
    const menu = this._menu ?? document.createElement("div");
    if (!this._menu) {
      menu.className = MENU_CLASS;
      menu.setAttribute("role", "listbox");
      // Keep editor focus while clicking an item.
      menu.addEventListener("mousedown", (event) => event.preventDefault());
      document.body.appendChild(menu);
      this._menu = menu;
    }
    menu.replaceChildren();

    let shown: SlashGroup | null = null;
    this._items.forEach((item, i) => {
      if (item.group !== shown) {
        shown = item.group;
        const head = document.createElement("div");
        head.className = `${MENU_CLASS}-group`;
        head.textContent = groupTitle(item.group);
        menu.appendChild(head);
      }
      const row = document.createElement("div");
      row.className = `${MENU_CLASS}-item`;
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", i === this._index ? "true" : "false");
      row.classList.toggle("is-active", i === this._index);
      const glyph = document.createElement("span");
      glyph.className = `${MENU_CLASS}-glyph`;
      glyph.textContent = item.glyph;
      const label = document.createElement("span");
      label.textContent = t.__(item.label);
      row.append(glyph, label);
      row.addEventListener("mousemove", () => {
        if (this._index !== i) {
          this._index = i;
          this._render();
        }
      });
      row.addEventListener("click", () => {
        this._index = i;
        this.choose();
      });
      menu.appendChild(row);
    });

    this._place(menu);
    menu
      .querySelector(".is-active")
      ?.scrollIntoView({ block: "nearest" });
  }

  private _place(menu: HTMLElement): void {
    // Layout may not be read while the editor is updating, so measure afterwards.
    this._view.requestMeasure({
      read: (view) => view.coordsAtPos(view.state.selection.main.head),
      write: (rect) => {
        if (!rect || this._menu !== menu) {
          return;
        }
        const gap = 6;
        const width = menu.offsetWidth;
        const height = menu.offsetHeight;
        const left = Math.max(
          8,
          Math.min(rect.left, window.innerWidth - width - 8),
        );
        const below = rect.bottom + gap;
        const top =
          below + height > window.innerHeight && rect.top - gap - height > 8
            ? rect.top - gap - height
            : below;
        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;
      },
    });
  }
}

const slashPlugin = ViewPlugin.fromClass(SlashMenuPlugin);

const handle =
  (run: (menu: SlashMenuPlugin) => boolean) =>
  (view: EditorView): boolean => {
    const menu = view.plugin(slashPlugin);
    return menu && menu.isOpen ? run(menu) : false;
  };

export const createSlashMenuExtension = (): Extension => [
  slashPlugin,
  // Above the editor's own Enter / Arrow bindings, but only while the menu is open.
  Prec.highest(
    keymap.of([
      { key: "ArrowDown", run: handle((m) => (m.move(1), true)) },
      { key: "ArrowUp", run: handle((m) => (m.move(-1), true)) },
      { key: "Enter", run: handle((m) => m.choose()) },
      { key: "Tab", run: handle((m) => m.choose()) },
      { key: "Escape", run: handle((m) => (m.close(), true)) },
    ]),
  ),
];
