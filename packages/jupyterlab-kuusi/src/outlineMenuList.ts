/**
 * Shared body for every "Outline" dropdown (Article/Markdown capsule,
 * Notebook and Editor toolbars): a sticky H1–H6 depth filter row, then the
 * heading list below it. Selecting a level shows headings down to and
 * including that level (like Word's outline-navigation levels) and hides
 * anything deeper; the row stays pinned while the list scrolls.
 */
import type { KuusiTranslator } from "./kuusiI18n";

export type OutlineMenuHeading = { title: string; level: number };

const MAX_OUTLINE_LEVEL = 6;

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

/** Renders the filter bar and the (filtered) heading list into `menu`, replacing its contents. */
export const renderOutlineMenuList = <H extends OutlineMenuHeading>(
  menu: HTMLElement,
  t: KuusiTranslator,
  headings: H[],
  maxLevel: number,
  onPick: (heading: H) => void,
  onLevelChange: (level: number) => void,
): void => {
  menu.replaceChildren();
  menu.appendChild(createLevelFilterBar(maxLevel, onLevelChange));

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
