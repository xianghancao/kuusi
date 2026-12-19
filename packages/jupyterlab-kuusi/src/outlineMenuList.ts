/**
 * Shared body for every "Outline" dropdown (Article/Markdown capsule,
 * Notebook and Editor toolbars): a close button and drag handle, then a row of
 * H1–H4 depth buttons plus Numbering, Search and Pin toggles, then the
 * expand/collapse-all buttons — all pinned to the top while the list below
 * scrolls — then the heading list itself. A depth button shows headings down
 * to and including that level (H4 = H4 and deeper), like Word's
 * outline-navigation levels. Every heading with children folds and unfolds,
 * and on open the list scrolls to and marks the heading the cursor is in.
 * Picking a heading jumps but never closes the menu — only the close
 * button, Escape or an outside click does. That is while the menu is pinned
 * under its button (the default). Clicking the pin (or dragging the handle)
 * unpins it: it floats, stays open until the close button, and sits free of
 * its trigger — see `data-kuusi-dragged` in formatToolbar.ts, which stops
 * the normal anchor-under-trigger repositioning once the user has moved it.
 *
 * What the list shows is `outlineModel.ts`; this file is the DOM around it.
 */
import {
  caretDownIcon,
  caretRightIcon,
  collapseAllIcon,
  expandAllIcon,
  numberingIcon,
  searchIcon,
  type LabIcon,
} from "@jupyterlab/ui-components";

import { closeKuusiDropdownMenus, repinKuusiDropdownMenu } from "./formatToolbar";
import { locateIcon, pinnedIcon, unpinnedIcon } from "./kuusiIcon";
import type { KuusiTranslator } from "./kuusiI18n";
import {
  OUTLINE_DEPTH_BUTTONS,
  currentOutlineRow,
  depthForButton,
  foldableOutline,
  hasVisibleChildren,
  outlineAncestors,
  outlineNumbers,
  visibleOutline,
} from "./outlineModel";

export type OutlineMenuHeading = { title: string; level: number };

const MIN_OUTLINE_MENU_WIDTH = 80;
const MIN_OUTLINE_MENU_HEIGHT = 120;

/** Top-left close button — the only click on a heading row ever closes the
 * menu again is this, Escape, or clicking outside it. */
const createCloseButton = (t: KuusiTranslator, onClose: () => void): HTMLElement => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "jp-KuusiOutlineMenu-closeButton";
  button.title = t.outlineMenuClose();
  button.setAttribute("aria-label", t.outlineMenuClose());
  button.textContent = "×";
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClose();
  });

  return button;
};

/** Pointer-drag the menu to anywhere on screen; released with the pointer.
 * Only while the menu is unpinned — pinned, the handle is hidden and the menu
 * stays under its button. */
const createDragHandle = (menu: HTMLElement, t: KuusiTranslator): HTMLElement => {
  const handle = document.createElement("div");
  handle.className = "jp-KuusiOutlineMenu-dragHandle";
  handle.title = t.outlineMenuDragHandle();
  handle.setAttribute("aria-label", t.outlineMenuDragHandle());

  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;

  const onPointerMove = (event: PointerEvent): void => {
    menu.style.left = `${startLeft + (event.clientX - startX)}px`;
    menu.style.top = `${startTop + (event.clientY - startY)}px`;
    menu.style.right = "auto";
    menu.style.bottom = "auto";
  };

  const onPointerUp = (): void => {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
  };

  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = menu.getBoundingClientRect();
    startX = event.clientX;
    startY = event.clientY;
    startLeft = rect.left;
    startTop = rect.top;
    if (menu.dataset.kuusiFloating !== "true") {
      return;
    }
    menu.dataset.kuusiDragged = "true";
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp, { once: true });
  });

  return handle;
};

/** Drag the menu's bottom (height) or right (width) edge to resize it; marks
 * it dragged (shared with the drag handle) so the next reposition pass
 * (formatToolbar.ts's positionKuusiDropdownMenu) leaves the chosen size alone. */
const createResizeHandle = (
  menu: HTMLElement,
  axis: "width" | "height",
  t: KuusiTranslator,
): HTMLElement => {
  const handle = document.createElement("div");
  handle.className =
    axis === "width"
      ? "jp-KuusiOutlineMenu-resizeHandle jp-KuusiOutlineMenu-resizeHandle--right"
      : "jp-KuusiOutlineMenu-resizeHandle jp-KuusiOutlineMenu-resizeHandle--bottom";
  const label =
    axis === "width" ? t.outlineMenuResizeWidth() : t.outlineMenuResizeHeight();
  handle.title = label;
  handle.setAttribute("aria-label", label);

  let startPos = 0;
  let startSize = 0;

  const onPointerMove = (event: PointerEvent): void => {
    const delta =
      axis === "width" ? event.clientX - startPos : event.clientY - startPos;
    const min = axis === "width" ? MIN_OUTLINE_MENU_WIDTH : MIN_OUTLINE_MENU_HEIGHT;
    const next = Math.max(min, startSize + delta);

    if (axis === "width") {
      menu.style.width = `${next}px`;
      menu.style.maxWidth = "none";
    } else {
      menu.style.height = `${next}px`;
      menu.style.maxHeight = "none";
      menu.style.overflowY = "auto";
    }
  };

  const onPointerUp = (): void => {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
  };

  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = menu.getBoundingClientRect();
    startPos = axis === "width" ? event.clientX : event.clientY;
    startSize = axis === "width" ? rect.width : rect.height;
    menu.dataset.kuusiDragged = "true";
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp, { once: true });
  });

  return handle;
};

/** What one Outline button remembers between openings. `floating`, `searchOpen`,
 * `query` and `collapsed` are per opening (`beginOutlineSession`): a fresh
 * outline is a plain dropdown, unsearched and fully unfolded. */
export type OutlineMenuState = {
  /** Which depth button is active (1–OUTLINE_DEPTH_BUTTONS). */
  depthButton: number;
  numbered: boolean;
  /** False (the default) = pinned under the button, a plain dropdown; true =
   * unpinned: free to float, stays open until its close button. */
  floating: boolean;
  searchOpen: boolean;
  query: string;
  /** Indices (into the full heading list) of folded headings. */
  collapsed: Set<number>;
};

export const createOutlineMenuState = (depthButton = 2): OutlineMenuState => ({
  depthButton,
  numbered: false,
  floating: false,
  searchOpen: false,
  query: "",
  collapsed: new Set<number>(),
});

export const beginOutlineSession = (state: OutlineMenuState): void => {
  state.floating = false;
  state.searchOpen = false;
  state.query = "";
  state.collapsed.clear();
};

/** Close an Outline menu for good — also when it is floating, which every
 * other close path (Escape, sibling menus opening) leaves open. */
export const closeOutlineMenu = (menu: HTMLElement, root: HTMLElement): void => {
  delete menu.dataset.kuusiFloating;
  closeKuusiDropdownMenus(root);
};

/** A floating menu lives under <body> and outlasts its toolbar's tab, so it
 * hides with the document it belongs to and goes when that document does. */
export const suspendOutlineMenu = (menu: HTMLElement, suspended: boolean): void => {
  menu.style.visibility = suspended ? "hidden" : "";
};

export const disposeOutlineMenu = (menu: HTMLElement): void => {
  delete menu.dataset.kuusiFloating;
  menu.remove();
};

const createIconButton = (
  icon: LabIcon,
  className: string,
  onClick: () => void,
): HTMLButtonElement => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  icon.render(button);
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });

  return button;
};

const setButtonLabel = (button: HTMLElement, label: string): void => {
  button.title = label;
  button.setAttribute("aria-label", label);
};

/** Append `text` with every case-insensitive occurrence of `query` in <mark>. */
const appendHighlighted = (parent: HTMLElement, text: string, query: string): void => {
  const needle = query.trim().toLowerCase();

  if (needle === "") {
    parent.append(text);
    return;
  }

  const lower = text.toLowerCase();
  let from = 0;

  for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, from)) {
    parent.append(text.slice(from, at));
    const mark = document.createElement("mark");
    mark.textContent = text.slice(at, at + needle.length);
    parent.appendChild(mark);
    from = at + needle.length;
  }
  parent.append(text.slice(from));
};

export type OutlineMenuOptions<H extends OutlineMenuHeading> = {
  menu: HTMLElement;
  t: KuusiTranslator;
  headings: H[];
  state: OutlineMenuState;
  /** Index (into `headings`) of the heading the cursor is in, or null. Asked
   * again when `locate` runs, once the menu is laid out, since the position
   * can still be settling (the Article view scrolls to follow its editor). */
  currentIndex: () => number | null;
  onPick: (heading: H) => void;
  onClose: () => void;
};

/**
 * Renders the header (close, drag, fold-all, depth/number/search/float) and
 * the heading list into `menu`, replacing its contents. Every control updates
 * the menu in place — the search box keeps its focus while you type — so the
 * caller never rebuilds it for a state change. Returns `locate`: call it once
 * the menu is open and laid out to unfold to, scroll to and mark the current
 * heading.
 */
export const renderOutlineMenuList = <H extends OutlineMenuHeading>(
  options: OutlineMenuOptions<H>,
): (() => void) => {
  const { menu, t, headings, state, onPick, onClose } = options;
  let current = options.currentIndex();

  menu.replaceChildren();
  menu.append(
    createResizeHandle(menu, "width", t),
    createResizeHandle(menu, "height", t),
  );

  const maxLevel = (): number => depthForButton(state.depthButton);

  // --- header ---------------------------------------------------------
  const expandAll = createIconButton(
    expandAllIcon,
    "jp-KuusiOutlineMenu-iconButton",
    () => {
      // Everything: unfold every heading AND show every level — with the
      // default depth (H2) nothing is folded, so unfolding alone changed
      // nothing visible.
      state.collapsed.clear();
      state.depthButton = OUTLINE_DEPTH_BUTTONS;
      refresh();
    },
  );
  setButtonLabel(expandAll, t.outlineMenuExpandAll());

  const collapseAll = createIconButton(
    collapseAllIcon,
    "jp-KuusiOutlineMenu-iconButton",
    () => {
      state.collapsed = new Set(foldableOutline(headings, maxLevel()));
      refresh();
    },
  );
  setButtonLabel(collapseAll, t.outlineMenuCollapseAll());

  const topRow = document.createElement("div");
  topRow.className = "jp-KuusiOutlineMenu-topRow";
  topRow.append(
    createCloseButton(t, () => {
      delete menu.dataset.kuusiFloating;
      onClose();
    }),
    createDragHandle(menu, t),
  );

  // Fold controls sit right above the heading list, as in Jupyter's own
  // table of contents, rather than up with close / drag.
  const foldRow = document.createElement("div");
  foldRow.className = "jp-KuusiOutlineMenu-foldRow";
  const locateButton = createIconButton(
    locateIcon,
    "jp-KuusiOutlineMenu-iconButton",
    () => locateCurrent(true),
  );
  setButtonLabel(locateButton, t.outlineMenuLocate());
  foldRow.append(expandAll, collapseAll, locateButton);

  const depthButtons: HTMLButtonElement[] = [];
  const filterBar = document.createElement("div");
  filterBar.className = "jp-KuusiOutlineMenu-filterBar";
  filterBar.setAttribute("role", "group");

  for (let level = 1; level <= OUTLINE_DEPTH_BUTTONS; level += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "jp-KuusiOutlineMenu-filterButton";
    button.textContent = `H${level}`;
    if (level === OUTLINE_DEPTH_BUTTONS) {
      setButtonLabel(button, t.outlineMenuDeepestLevel());
    }
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      state.depthButton = level;
      refresh();
    });
    depthButtons.push(button);
    filterBar.appendChild(button);
  }

  const toggleClass = "jp-KuusiOutlineMenu-filterButton jp-KuusiOutlineMenu-toggleButton";
  const numberButton = createIconButton(numberingIcon, toggleClass, () => {
    state.numbered = !state.numbered;
    refresh();
  });
  setButtonLabel(numberButton, t.outlineMenuNumbering());

  const searchInput = document.createElement("input");
  const searchButton = createIconButton(searchIcon, toggleClass, () => {
    state.searchOpen = !state.searchOpen;
    if (!state.searchOpen) {
      state.query = "";
      searchInput.value = "";
    }
    refresh();
    if (state.searchOpen) {
      searchInput.focus();
    }
  });
  setButtonLabel(searchButton, t.outlineMenuSearch());

  // The pin: pressed (the default) = pinned under the button; click to unpin
  // and let the menu float.
  const pinButton = createIconButton(pinnedIcon, toggleClass, () => {
    state.floating = !state.floating;
    refresh();
    if (!state.floating) {
      // Pinned again: back under the button, at the default size.
      repinKuusiDropdownMenu(menu);
    }
  });

  // The depth buttons fill the first row; the tools wrap onto the next, as
  // the menu is narrow.
  const rowBreak = document.createElement("span");
  rowBreak.className = "jp-KuusiOutlineMenu-break";
  filterBar.append(rowBreak, numberButton, searchButton, pinButton);

  const searchRow = document.createElement("div");
  searchRow.className = "jp-KuusiOutlineMenu-searchRow";
  searchInput.type = "search";
  searchInput.className = "jp-KuusiOutlineMenu-searchInput";
  searchInput.placeholder = t.outlineMenuSearchPlaceholder();
  searchInput.setAttribute("aria-label", t.outlineMenuSearch());
  searchInput.value = state.query;
  searchInput.addEventListener("click", (event) => event.stopPropagation());
  searchInput.addEventListener("input", () => {
    state.query = searchInput.value;
    refreshList();
  });
  searchInput.addEventListener("keydown", (event) => {
    // Typing here must not reach the document's own shortcuts.
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      const first = visibleOutline(headings, view())[0];
      if (first !== undefined) {
        pick(first);
      }
    }
  });
  searchRow.appendChild(searchInput);

  const header = document.createElement("div");
  header.className = "jp-KuusiOutlineMenu-header";
  header.append(topRow, filterBar, searchRow, foldRow);
  menu.appendChild(header);

  const list = document.createElement("div");
  list.className = "jp-KuusiOutlineMenu-list";
  menu.appendChild(list);

  // --- state -> DOM -----------------------------------------------------
  const view = () => ({
    maxLevel: maxLevel(),
    collapsed: state.collapsed,
    query: state.query,
  });

  const syncHeader = (): void => {
    depthButtons.forEach((button, index) => {
      const active = index + 1 === state.depthButton;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    const toggles: Array<[HTMLButtonElement, boolean]> = [
      [numberButton, state.numbered],
      [searchButton, state.searchOpen],
      [pinButton, !state.floating],
    ];
    toggles.forEach(([button, on]) => {
      button.classList.toggle("is-active", on);
      button.setAttribute("aria-pressed", String(on));
    });
    searchRow.hidden = !state.searchOpen;
    const pinned = !state.floating;
    pinButton.replaceChildren();
    (pinned ? pinnedIcon : unpinnedIcon).render(pinButton);
    setButtonLabel(
      pinButton,
      pinned ? t.outlineMenuPinned() : t.outlineMenuUnpinned(),
    );
    if (state.floating) {
      menu.dataset.kuusiFloating = "true";
    } else {
      delete menu.dataset.kuusiFloating;
    }
  };

  const pick = (index: number): void => {
    current = index;
    refreshList();
    onPick(headings[index]!);
  };

  const refreshList = (): void => {
    const scroll = menu.scrollTop;
    list.replaceChildren();

    if (headings.length === 0) {
      const empty = document.createElement("div");
      empty.className = "jp-KuusiArticle-sidebarEmpty";
      empty.textContent = t.sidebarNoHeadings();
      list.appendChild(empty);
      return;
    }

    const shown = visibleOutline(headings, view());

    if (shown.length === 0) {
      const empty = document.createElement("div");
      empty.className = "jp-KuusiArticle-sidebarEmpty";
      empty.textContent = t.outlineMenuNoMatches();
      list.appendChild(empty);
      return;
    }

    const searching = state.query.trim() !== "";
    const numbers = state.numbered ? outlineNumbers(headings) : null;
    // Based on every heading, not just the visible ones, so a level change
    // never shifts how deep an already-visible heading looks indented.
    const top = Math.min(...headings.map((h) => h.level));
    const row = currentOutlineRow(headings, current, maxLevel());

    shown.forEach((index) => {
      const heading = headings[index]!;
      const line = document.createElement("div");
      line.className = "jp-KuusiOutlineMenu-row";
      line.style.paddingLeft = `calc(${heading.level - top} * var(--kuusi-outline-indent, 4ch))`;
      line.classList.toggle("is-current", index === row);

      const foldable = !searching && hasVisibleChildren(headings, index, maxLevel());
      if (foldable) {
        const folded = state.collapsed.has(index);
        const toggle = createIconButton(
          folded ? caretRightIcon : caretDownIcon,
          "jp-KuusiOutlineMenu-fold",
          () => {
            if (folded) {
              state.collapsed.delete(index);
            } else {
              state.collapsed.add(index);
            }
            refreshList();
          },
        );
        setButtonLabel(toggle, folded ? t.outlineMenuExpand() : t.outlineMenuCollapse());
        toggle.setAttribute("aria-expanded", String(!folded));
        line.appendChild(toggle);
      } else {
        const spacer = document.createElement("span");
        spacer.className = "jp-KuusiOutlineMenu-fold jp-KuusiOutlineMenu-fold--leaf";
        line.appendChild(spacer);
      }

      const item = document.createElement("button");
      item.type = "button";
      item.className = "jp-KuusiFormatDropdown-item";
      item.setAttribute("role", "menuitem");
      item.title = heading.title;
      if (index === row) {
        item.setAttribute("aria-current", "true");
      }
      if (numbers) {
        const number = document.createElement("span");
        number.className = "jp-KuusiOutlineMenu-number";
        number.textContent = numbers[index]!;
        item.appendChild(number);
      }
      appendHighlighted(item, heading.title, state.query);
      item.addEventListener("click", (event) => {
        event.stopPropagation();
        pick(index);
      });
      line.appendChild(item);
      list.appendChild(line);
    });

    menu.scrollTop = scroll;
  };

  function refresh(): void {
    syncHeader();
    refreshList();
  }

  refresh();

  // Unfold the path down to the cursor's heading and scroll it to the middle.
  // `reveal` (the locate button) also widens the depth filter and drops a
  // search, so the heading is certain to be listed; on open it leaves the
  // reader's own depth alone.
  function locateCurrent(reveal: boolean): void {
    current = options.currentIndex();

    if (current === null) {
      refreshList();
      return;
    }

    if (reveal) {
      state.query = "";
      state.searchOpen = false;
      searchInput.value = "";
      const level = headings[current]!.level;
      if (level > maxLevel()) {
        state.depthButton = Math.min(level, OUTLINE_DEPTH_BUTTONS);
      }
      syncHeader();
    }

    outlineAncestors(headings, current).forEach((ancestor) => {
      state.collapsed.delete(ancestor);
    });
    refreshList();

    const target = list.querySelector<HTMLElement>(".jp-KuusiOutlineMenu-row.is-current");
    if (!target) {
      return;
    }

    const menuRect = menu.getBoundingClientRect();
    const rowRect = target.getBoundingClientRect();
    menu.scrollTop +=
      rowRect.top - menuRect.top - (menu.clientHeight - rowRect.height) / 2;
  }

  return () => locateCurrent(false);
};
