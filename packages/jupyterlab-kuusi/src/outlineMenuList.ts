/**
 * Shared body for every "Outline" dropdown (Article/Markdown capsule,
 * Notebook and Editor toolbars): a close button and drag handle, then a
 * H1–H6 depth filter row, all pinned to the top while the list below
 * scrolls, then the heading list itself. Selecting a level shows headings
 * down to and including that level (like Word's outline-navigation levels)
 * and hides anything deeper. Picking a heading jumps but never closes the
 * menu — only the close button, Escape, or an outside click does; the drag
 * handle lets the menu float free of its trigger — see `data-kuusi-dragged`
 * in formatToolbar.ts, which stops the normal anchor-under-trigger
 * repositioning once the user has moved it.
 */
import type { KuusiTranslator } from "./kuusiI18n";

export type OutlineMenuHeading = { title: string; level: number };

const MAX_OUTLINE_LEVEL = 6;
const MIN_OUTLINE_MENU_WIDTH = 160;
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

/** Pointer-drag the menu to anywhere on screen; released with the pointer. */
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

const createLevelFilterBar = (
  maxLevel: number,
  onSelect: (level: number) => void,
): HTMLElement => {
  const bar = document.createElement("div");
  bar.className = "jp-KuusiOutlineMenu-filterBar";
  bar.setAttribute("role", "group");

  for (let level = 1; level <= MAX_OUTLINE_LEVEL; level += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "jp-KuusiOutlineMenu-filterButton";
    button.textContent = `H${level}`;
    button.classList.toggle("is-active", level === maxLevel);
    button.setAttribute("aria-pressed", String(level === maxLevel));
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      onSelect(level);
    });
    bar.appendChild(button);
  }

  return bar;
};

/** Renders the close button, drag handle, filter bar and the (filtered)
 * heading list into `menu`, replacing its contents. */
export const renderOutlineMenuList = <H extends OutlineMenuHeading>(
  menu: HTMLElement,
  t: KuusiTranslator,
  headings: H[],
  maxLevel: number,
  onPick: (heading: H) => void,
  onLevelChange: (level: number) => void,
  onClose: () => void,
): void => {
  menu.replaceChildren();
  menu.append(
    createResizeHandle(menu, "width", t),
    createResizeHandle(menu, "height", t),
  );

  const topRow = document.createElement("div");
  topRow.className = "jp-KuusiOutlineMenu-topRow";
  topRow.append(createCloseButton(t, onClose), createDragHandle(menu, t));

  const header = document.createElement("div");
  header.className = "jp-KuusiOutlineMenu-header";
  header.append(topRow, createLevelFilterBar(maxLevel, onLevelChange));
  menu.appendChild(header);

  const visible = headings.filter((h) => h.level <= maxLevel);

  if (visible.length === 0) {
    const empty = document.createElement("div");
    empty.className = "jp-KuusiArticle-sidebarEmpty";
    empty.textContent = t.sidebarNoHeadings();
    menu.appendChild(empty);
    return;
  }

  // Based on every heading, not just the visible ones, so a level change
  // never shifts how deep an already-visible heading looks indented.
  const top = Math.min(...headings.map((h) => h.level));
  const list = document.createElement("div");
  list.className = "jp-KuusiOutlineMenu-list";

  visible.forEach((heading) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "jp-KuusiFormatDropdown-item";
    row.setAttribute("role", "menuitem");
    row.style.paddingLeft = `calc(8px + ${(heading.level - top) * 4}ch)`;
    row.textContent = heading.title;
    row.title = heading.title;
    row.addEventListener("click", (event) => {
      event.stopPropagation();
      onPick(heading);
    });
    list.appendChild(row);
  });

  menu.appendChild(list);
};
