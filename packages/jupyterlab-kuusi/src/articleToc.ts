/**
 * Article/Markdown toolbar: an "Outline" dropdown listing the document's
 * headings, click to jump. Shares heading extraction and the scroll-to-heading
 * behavior with the print Contents page (articleStructure.ts) and the
 * fullscreen sidebar's own Outline tab (articleSidebar.ts), so all three stay
 * in agreement about what counts as a heading.
 */
import { createCapsuleDropdown } from "./capsuleDropdown";
import { closeKuusiDropdownMenus } from "./formatToolbar";
import type { KuusiTranslator } from "./kuusiI18n";
import { contentHeadings, headingText, scrollDeskTo } from "./articleStructure";

type Heading = { el: HTMLElement; level: number; text: string };

const headingsIn = (root: HTMLElement): Heading[] => {
  const paper = root.querySelector<HTMLElement>(".jp-KuusiArticle-paper");

  if (!paper) {
    return [];
  }

  return contentHeadings(paper)
    .map((el) => ({
      el,
      level: Number(el.tagName.slice(1)),
      text: headingText(el),
    }))
    .filter((h) => h.text.length > 0);
};

export const createArticleTocToolbar = (
  root: HTMLElement,
  t: KuusiTranslator,
): HTMLElement =>
  createCapsuleDropdown(root, {
    toolbarClass: "jp-KuusiArticle-toc-toolbar",
    dropdownClass: "jp-KuusiArticleTocDropdown",
    triggerClass: "jp-KuusiArticleTocDropdown-trigger",
    ariaLabel: t.sidebarOutline(),
    triggerLabel: t.sidebarOutline(),
    menuClassName:
      "jp-KuusiFormatDropdown-menu jp-KuusiFormatDropdown-menu-wide jp-KuusiArticleTocMenu",
    fillMenu: (menu) => {
      const headings = headingsIn(root);

      if (headings.length === 0) {
        const empty = document.createElement("div");
        empty.className = "jp-KuusiArticle-sidebarEmpty";
        empty.textContent = t.sidebarNoHeadings();
        menu.appendChild(empty);
        return;
      }

      const top = Math.min(...headings.map((h) => h.level));

      headings.forEach((heading) => {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "jp-KuusiFormatDropdown-item";
        row.setAttribute("role", "menuitem");
        row.style.paddingLeft = `${10 + (heading.level - top) * 14}px`;
        row.textContent = heading.text;
        row.title = heading.text;
        row.addEventListener("click", (event) => {
          event.stopPropagation();
          closeKuusiDropdownMenus(root);
          scrollDeskTo(heading.el);
        });
        menu.appendChild(row);
      });
    },
  });
