/**
 * What each view tells the shared Outline menu: its headings, which one the
 * reader is in, and how to go to one. The menu itself (outlineMenuList.ts) is
 * identical everywhere; only these three answers differ per view, because the
 * views hold a document in different shapes — rendered DOM (Article, Book),
 * Markdown lines (Slides), cards, or a notebook model (Mind Map, Cells).
 *
 * A provider is built per opening and never kept: the document may have
 * changed since the last one.
 */
import type { IDocumentWidget } from "@jupyterlab/docregistry";
import type { MarkdownDocument } from "@jupyterlab/markdownviewer";
import type { Notebook } from "@jupyterlab/notebook";
import {
  buildNotebookOutline,
  parseMarkdownHeading,
  type OutlineNode,
} from "kuusi-kernel";

import { contentHeadings, headingText, scrollDeskTo } from "./articleStructure";
import { getBookPager } from "./bookCapsule";
import {
  FACTORY_KUUSI_MARKDOWN_BOOK,
  FACTORY_KUUSI_MARKDOWN_CARD,
  FACTORY_KUUSI_MARKDOWN_CELLS,
  FACTORY_KUUSI_MARKDOWN_MIND_MAP,
  FACTORY_KUUSI_MARKDOWN_SLIDES,
  FACTORY_KUUSI_NOTEBOOK,
  FACTORY_KUUSI_NOTEBOOK_ARTICLE,
  FACTORY_KUUSI_NOTEBOOK_BOOK,
  FACTORY_KUUSI_NOTEBOOK_CARD,
  FACTORY_KUUSI_NOTEBOOK_SLIDES,
  FACTORY_MARKDOWN_PREVIEW,
} from "./defaultOpeners/constants";
import { snapshotNotebookCells } from "./notebookCells";
import type { OutlineMenuHeading } from "./outlineMenuList";
import {
  cardIndexForHeadings,
  headingForCard,
  markdownHeadings,
} from "./outlineHeadings";
import { headingAtPosition } from "./outlineModel";

export type OutlineSnapshot = {
  headings: OutlineMenuHeading[];
  /** Index (into `headings`) of the heading the reader is in, or null. */
  current: () => number | null;
  jump: (index: number) => void;
};

export type OutlineProvider = () => OutlineSnapshot;

// --- notebook models (the classic Notebook / Editor toolbars, Mind Map, Cells)

export type FlatHeading = { title: string; level: number; cellIndex: number };

export const flattenOutline = (
  node: OutlineNode,
  out: FlatHeading[] = [],
): FlatHeading[] => {
  for (const child of node.children) {
    if (child.headingLevel !== null && child.cellIndex !== null) {
      out.push({
        title: child.title,
        level: child.headingLevel,
        cellIndex: child.cellIndex,
      });
    }
    flattenOutline(child, out);
  }
  return out;
};

type MindMapLike = {
  notebook: Notebook;
  syncActiveCellFromNotebook(cellIndex: number, options?: { center?: boolean }): void;
};

const mindMapProvider =
  (widget: IDocumentWidget): OutlineProvider =>
  () => {
    const view = widget.content as unknown as MindMapLike;
    const model = view.notebook.model;
    const headings = model
      ? flattenOutline(buildNotebookOutline(snapshotNotebookCells(model)))
      : [];

    return {
      headings,
      current: () =>
        headingAtPosition(
          headings.map((h) => h.cellIndex),
          view.notebook.activeCellIndex,
        ),
      jump: (index) => {
        view.syncActiveCellFromNotebook(headings[index]!.cellIndex, { center: true });
      },
    };
  };

/** Cells is a flat notebook: a heading is a cell that opens with one. */
const cellsProvider =
  (widget: IDocumentWidget): OutlineProvider =>
  () => {
    const notebook = (widget.content as unknown as { notebook: Notebook }).notebook;
    const model = notebook.model;
    const headings: FlatHeading[] = [];

    for (let index = 0; model && index < model.cells.length; index += 1) {
      const cell = model.cells.get(index);
      const parsed =
        cell.type === "markdown"
          ? parseMarkdownHeading(cell.sharedModel.getSource())
          : null;

      if (parsed && parsed.title !== "") {
        headings.push({ title: parsed.title, level: parsed.level, cellIndex: index });
      }
    }

    return {
      headings,
      current: () =>
        headingAtPosition(
          headings.map((h) => h.cellIndex),
          notebook.activeCellIndex,
        ),
      jump: (index) => {
        const cellIndex = headings[index]!.cellIndex;
        // Command mode first: selecting a Markdown cell while editing would
        // un-render it.
        notebook.mode = "command";
        notebook.activeCellIndex = cellIndex;
        void notebook.scrollToItem?.(cellIndex, "smart");
      },
    };
  };

// --- Markdown text (Slides, Card)

type SlidesLike = {
  showSourceLine(source: string, line: number): void;
  sourceLineForCurrentSlide(): number;
};

const slidesProvider =
  (widget: IDocumentWidget): OutlineProvider =>
  () => {
    const view = widget.content as unknown as SlidesLike;
    const source = widget.context.model.toString();
    const headings = markdownHeadings(source);

    return {
      headings,
      current: () =>
        headingAtPosition(
          headings.map((h) => h.line),
          view.sourceLineForCurrentSlide(),
        ),
      jump: (index) => {
        view.showSourceLine(source, headings[index]!.line);
      },
    };
  };

type CardLike = {
  frontHeadingLevel: number;
  currentCardIndex: number | null;
  showCardAt(cardIndex: number): void;
};

/** A card deck shows one card at a time, so a heading stands for the card it
 * lives in: its own front, or the card whose back it is part of. */
const cardProvider =
  (widget: IDocumentWidget): OutlineProvider =>
  () => {
    const view = widget.content as unknown as CardLike;
    const headings = markdownHeadings(widget.context.model.toString());
    const level = view.frontHeadingLevel;
    const cardOf = cardIndexForHeadings(headings, level);

    return {
      headings,
      current: () => {
        const card = view.currentCardIndex;
        return card === null ? null : headingForCard(headings, level, card);
      },
      jump: (index) => {
        const card = cardOf[index];
        if (card !== null && card !== undefined) {
          view.showCardAt(card);
        }
      },
    };
  };

// --- rendered DOM (Article, Book)

export type DomHeading = { el: HTMLElement; level: number; title: string };

export const domHeadings = (root: HTMLElement): DomHeading[] => {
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

/** Where the reader is: the last heading at or above the top of the desk
 * (or, in the fullscreen page strip, left of its middle). Null above the
 * first heading. */
export const articleHeadingIndex = (
  root: HTMLElement,
  headings: DomHeading[],
): number | null => {
  const desk = root.querySelector<HTMLElement>(".jp-KuusiArticle-paper");

  if (!desk || headings.length === 0) {
    return null;
  }

  const strip =
    desk.dataset.kuusiArticleFullscreen === "1" &&
    desk.dataset.kuusiArticlePageScroll !== "vertical";
  const deskRect = desk.getBoundingClientRect();
  const starts = headings.map((heading) => {
    const rect = heading.el.getBoundingClientRect();
    return strip ? rect.left - deskRect.left : rect.top - deskRect.top;
  });

  // `scrollDeskTo` parks a picked heading ~24px below the top; allow for it.
  return headingAtPosition(starts, strip ? desk.clientWidth / 2 : 32);
};

const articleProvider =
  (widget: IDocumentWidget): OutlineProvider =>
  () => {
    const headings = domHeadings(widget.node);

    return {
      headings,
      current: () => articleHeadingIndex(widget.node, headings),
      jump: (index) => {
        scrollDeskTo(headings[index]!.el);
      },
    };
  };

/**
 * A Book is read two facing pages at a time and the stage only ever shows
 * one spread of a long two-column flow, scrolled in whole-spread steps. A
 * heading's spread is therefore its distance from the top of that flow in
 * stage heights, whichever of the two pages it is on. The reader is "in" the
 * first heading that starts on the spread on screen, or, when the spread
 * starts mid-section, the last heading before it.
 */
const bookProvider =
  (widget: IDocumentWidget): OutlineProvider =>
  () => {
    const stage = widget.node.querySelector<HTMLElement>(".jp-KuusiBook-stage");
    const pager = getBookPager(widget as unknown as MarkdownDocument);
    const headings = stage
      ? contentHeadings(stage)
          .map((el) => ({
            el,
            level: Number(el.tagName.slice(1)),
            title: headingText(el),
          }))
          .filter((h) => h.title.length > 0)
      : [];
    // The pane can be zoomed, which scales on-screen rects but not
    // `scrollTop`/`clientHeight`; bring rects back to layout pixels.
    const stageRect = stage?.getBoundingClientRect();
    const scale =
      stage && stageRect && stage.clientHeight > 0
        ? stageRect.height / stage.clientHeight
        : 1;
    const spreadOf = headings.map(({ el }) =>
      stage && stageRect && stage.clientHeight > 0 && scale > 0
        ? Math.floor(
            ((el.getBoundingClientRect().top - stageRect.top) / scale +
              stage.scrollTop) /
              stage.clientHeight +
              1e-6,
          )
        : 0,
    );

    return {
      headings,
      current: () => {
        if (!pager) {
          return null;
        }
        const spread = pager.spreadIndex();
        const first = spreadOf.indexOf(spread);
        return first !== -1 ? first : headingAtPosition(spreadOf, spread);
      },
      jump: (index) => {
        pager?.goToSpread(spreadOf[index]!);
      },
    };
  };

const PROVIDERS: Record<string, (widget: IDocumentWidget) => OutlineProvider> = {
  [FACTORY_MARKDOWN_PREVIEW]: articleProvider,
  [FACTORY_KUUSI_NOTEBOOK_ARTICLE]: articleProvider,
  [FACTORY_KUUSI_MARKDOWN_BOOK]: bookProvider,
  [FACTORY_KUUSI_NOTEBOOK_BOOK]: bookProvider,
  [FACTORY_KUUSI_MARKDOWN_SLIDES]: slidesProvider,
  [FACTORY_KUUSI_NOTEBOOK_SLIDES]: slidesProvider,
  [FACTORY_KUUSI_MARKDOWN_CARD]: cardProvider,
  [FACTORY_KUUSI_NOTEBOOK_CARD]: cardProvider,
  [FACTORY_KUUSI_MARKDOWN_MIND_MAP]: mindMapProvider,
  [FACTORY_KUUSI_NOTEBOOK]: mindMapProvider,
  [FACTORY_KUUSI_MARKDOWN_CELLS]: cellsProvider,
};

/** Every render view that gets an Outline button. */
export const OUTLINE_FACTORIES: ReadonlySet<string> = new Set(Object.keys(PROVIDERS));

/** The provider for a view's document widget, or null for an unknown view. */
export const createOutlineProvider = (
  widget: IDocumentWidget,
  factoryName: string,
): OutlineProvider | null => PROVIDERS[factoryName]?.(widget) ?? null;
