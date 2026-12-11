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

export const createArticleTocToolbar = (
  root: HTMLElement,
  t: KuusiTranslator,
): HTMLElement => {
  // Outside fillMenu: a level change must survive the rebuild it triggers.
  let maxLevel = 1;

  return createCapsuleDropdown(root, {
    toolbarClass: "jp-KuusiArticle-toc-toolbar",
    dropdownClass: "jp-KuusiArticleTocDropdown",
    triggerClass: "jp-KuusiArticleTocDropdown-trigger",
    ariaLabel: t.sidebarOutline(),
    triggerLabel: t.sidebarOutline(),
    menuClassName:
      "jp-KuusiFormatDropdown-menu jp-KuusiFormatDropdown-menu-wide jp-KuusiArticleTocMenu",
    fillMenu: (menu, rebuild) => {
      renderOutlineMenuList(
        menu,
        t,
        headingsIn(root),
        maxLevel,
        (heading) => {
          scrollDeskTo(heading.el);
        },
        (level) => {
          maxLevel = level;
          rebuild();
        },
        () => {
          closeKuusiDropdownMenus(root);
        },
      );
    },
  });
};
