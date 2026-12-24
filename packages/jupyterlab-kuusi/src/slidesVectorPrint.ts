import type { IDocumentWidget } from "@jupyterlab/docregistry";

import { MarkdownSlidesDocumentWidget } from "./markdownSlides/markdownSlidesWidget";
import { hostActions } from "./hostActions";

const PAGE_CLASS = "kuusi-vector-page";

/** Canonical stage boxes — must match `slides.css` ratio rules. */
const STAGE_SIZE_BY_RATIO: Record<string, { width: number; height: number }> = {
  "16:9": { width: 960, height: 540 },
  "4:3": { width: 960, height: 720 },
  "1:1": { width: 720, height: 720 },
};

/** True when the open view is Slides with at least one slide to print. */
export const slidesVectorPdfAvailable = (widget: IDocumentWidget): boolean =>
  widget instanceof MarkdownSlidesDocumentWidget &&
  widget.content.slideCount > 0;

/**
 * Names for the Chinese fallback fonts. Hidden system fonts (names starting
 * with a dot) cannot be embedded by the PDF writer; naming a real font keeps
 * Han characters selectable.
 */
const CJK_FALLBACK =
  '"PingFang SC", "Hiragino Sans GB", "Heiti SC", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC"';

const keepRuleForPages = (rule: CSSRule): boolean =>
  !(rule instanceof CSSMediaRule && /max-width/i.test(rule.media.mediaText));

const styleSheetsHtml = (): string =>
  Array.from(document.styleSheets)
    .map((sheet) => {
      try {
        return `<style>${Array.from(sheet.cssRules)
          .filter(keepRuleForPages)
          .map((rule) => rule.cssText)
          .join("\n")}</style>`;
      } catch {
        return sheet.ownerNode instanceof Element
          ? sheet.ownerNode.outerHTML
          : "";
      }
    })
    .join("\n");

const escapeAttr = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

const cssMm = (px: number): string => `${((px / 96) * 25.4).toFixed(3)}mm`;

const addCjkFallbacks = (el: HTMLElement): void => {
  const names: string[] = [];
  for (let i = 0; i < el.style.length; i += 1) {
    const name = el.style[i];
    if (name.startsWith("--") && name.endsWith("font-family")) {
      names.push(name);
    }
  }

  names.forEach((name) => {
    const value = el.style.getPropertyValue(name).trim();
    if (value && !value.includes("PingFang SC")) {
      el.style.setProperty(name, `${value}, ${CJK_FALLBACK}`);
    }
  });
};

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

const waitForImages = async (root: HTMLElement): Promise<void> => {
  const images = Array.from(root.querySelectorAll("img")).filter(
    (img) => !img.complete,
  );
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          img.addEventListener("load", () => resolve(), { once: true });
          img.addEventListener("error", () => resolve(), { once: true });
        }),
    ),
  );
};

const waitForPrintAssets = async (doc: Document): Promise<void> => {
  const images = Array.from(doc.images).filter((img) => !img.complete);
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          img.addEventListener("load", () => resolve(), { once: true });
          img.addEventListener("error", () => resolve(), { once: true });
        }),
    ),
  );
  await doc.fonts?.ready;
};

/** Host that carries `applySlidesAppearance` vars / data attributes. */
const slidesAppearanceHost = (
  widget: MarkdownSlidesDocumentWidget,
): HTMLElement => {
  const stage = widget.content.stageNode;
  return (
    stage.closest<HTMLElement>(".jp-KuusiMarkdownSlides") ??
    widget.content.node
  );
};

/** Design box for the current ratio (same pixels the on-screen stage uses). */
const designStageSize = (
  host: HTMLElement,
  stage: HTMLElement,
): { width: number; height: number } => {
  const ratio = host.getAttribute("data-kuusi-slides-ratio") || "16:9";
  const known = STAGE_SIZE_BY_RATIO[ratio];
  if (known) {
    return known;
  }
  const width = stage.offsetWidth;
  const height = stage.offsetHeight;
  return { width, height };
};

const copyHostShell = (host: HTMLElement): HTMLElement => {
  const shell = document.createElement("div");
  shell.className = host.className;
  Array.from(host.attributes).forEach((attr) => {
    if (attr.name === "class" || attr.name === "style") {
      return;
    }
    if (attr.name.startsWith("data-") || attr.name === "id") {
      if (attr.name !== "id") {
        shell.setAttribute(attr.name, attr.value);
      }
    }
  });
  // Inline custom properties (fonts, colours, chrome sizes).
  for (let i = 0; i < host.style.length; i += 1) {
    const name = host.style[i];
    shell.style.setProperty(name, host.style.getPropertyValue(name));
  }
  addCjkFallbacks(shell);
  shell.style.setProperty("--kuusi-render-zoom", "1");
  shell.style.setProperty("--kuusi-slides-play-scale", "1");
  shell.classList.remove("is-kuusi-playing");
  return shell;
};

/**
 * Snap live camera zoom to 1 for the duration of cloning so the captured
 * DOM matches the design-size stage the user sees (transform scale only).
 */
const withDesignZoom = async <T>(
  host: HTMLElement,
  stage: HTMLElement,
  run: () => Promise<T>,
): Promise<T> => {
  const hostZoom = host.style.getPropertyValue("--kuusi-render-zoom");
  const hostPlay = host.style.getPropertyValue("--kuusi-slides-play-scale");
  const stageZoom = stage.style.getPropertyValue("--kuusi-render-zoom");
  const stagePlay = stage.style.getPropertyValue("--kuusi-slides-play-scale");
  host.style.setProperty("--kuusi-render-zoom", "1");
  host.style.setProperty("--kuusi-slides-play-scale", "1");
  stage.style.setProperty("--kuusi-render-zoom", "1");
  stage.style.setProperty("--kuusi-slides-play-scale", "1");
  try {
    await nextFrame();
    return await run();
  } finally {
    const restore = (
      el: HTMLElement,
      name: string,
      previous: string,
    ): void => {
      if (previous) {
        el.style.setProperty(name, previous);
      } else {
        el.style.removeProperty(name);
      }
    };
    restore(host, "--kuusi-render-zoom", hostZoom);
    restore(host, "--kuusi-slides-play-scale", hostPlay);
    restore(stage, "--kuusi-render-zoom", stageZoom);
    restore(stage, "--kuusi-slides-play-scale", stagePlay);
  }
};

const buildSlidesPrintHtml = async (
  widget: MarkdownSlidesDocumentWidget,
  title: string,
): Promise<{ html: string; width: number; height: number } | null> => {
  const viewer = widget.content;
  const stage = viewer.stageNode;
  const host = slidesAppearanceHost(widget);
  const { width, height } = designStageSize(host, stage);

  if (width <= 0 || height <= 0 || viewer.slideCount === 0) {
    return null;
  }

  const wrappers: string[] = [];

  await withDesignZoom(host, stage, async () => {
    await document.fonts?.ready;
    await viewer.forEachRenderedSlide(async () => {
      await nextFrame();
      await waitForImages(stage);
      await document.fonts?.ready;

      const page = document.createElement("div");
      page.className = PAGE_CLASS;
      page.style.cssText =
        `width:${width}px;height:${height}px;overflow:hidden;position:relative;` +
        "flex:none;box-sizing:border-box;";

      const shell = copyHostShell(host);
      shell.style.cssText +=
        `;position:relative;width:${width}px;height:${height}px;margin:0;` +
        "overflow:hidden;background:transparent;box-sizing:border-box;";

      const clone = stage.cloneNode(true) as HTMLElement;
      clone.removeAttribute("id");
      clone.classList.remove(
        "jp-KuusiRenderZoomTarget",
        "jp-KuusiRenderZoomTarget--moving",
      );
      clone.style.removeProperty("--kuusi-render-zoom");
      clone.style.removeProperty("--kuusi-slides-play-scale");
      clone.style.setProperty("transform", "none", "important");
      clone.style.setProperty("zoom", "1", "important");
      clone.style.setProperty("box-shadow", "none", "important");
      clone.style.setProperty("border-radius", "0", "important");
      clone.style.setProperty("margin", "0", "important");
      clone.style.setProperty("width", `${width}px`, "important");
      clone.style.setProperty("height", `${height}px`, "important");
      clone.style.setProperty("max-width", "none", "important");
      clone.style.setProperty("max-height", "none", "important");
      clone.style.setProperty("box-sizing", "border-box", "important");

      shell.appendChild(clone);
      page.appendChild(shell);
      wrappers.push(page.outerHTML);
    });
  });

  if (wrappers.length === 0) {
    return null;
  }

  // Prefer mm: Mac custom paper sizes are authored in mm, and a single
  // @page beats duplicate in/mm rules that some engines pick inconsistently.
  const pageWmm = cssMm(width);
  const pageHmm = cssMm(height);
  const root = document.documentElement;
  const attrs = Array.from(root.attributes)
    .map((a) => `${a.name}="${escapeAttr(a.value)}"`)
    .join(" ");
  const html =
    `<!doctype html><html ${attrs}><head><meta charset="utf-8">` +
    `<title>${escapeAttr(title)}</title><base href="${escapeAttr(location.href)}">` +
    styleSheetsHtml() +
    "<style>" +
    "html,body{margin:0!important;padding:0!important;height:auto!important;" +
    "overflow:visible!important;-webkit-print-color-adjust:exact;" +
    "print-color-adjust:exact}" +
    // Keep the live slide fonts (layout fidelity). CJK fallbacks are on the
    // host CSS vars already — do not swap --jp-content-font-family or the
    // stage reflows and overflow:hidden clips the bottom/right.
    // Screen-only desk padding; print zeroes it and pins each page to 0,0 so
    // Mac custom-paper margins / lab body chrome cannot shove the slide down.
    `body{background:#e8e8e8!important;padding:24px 0!important;width:${width}px;` +
    `min-width:${width}px;max-width:${width}px;box-sizing:border-box}` +
    `.${PAGE_CLASS}{margin:0 auto 24px!important;padding:0!important;` +
    `box-shadow:0 1px 6px rgb(0 0 0 / 25%);` +
    `width:${width}px!important;height:${height}px!important;overflow:hidden!important;` +
    "box-sizing:border-box!important;position:relative!important}" +
    `.${PAGE_CLASS} > *{margin:0!important;padding:0!important;` +
    `width:${width}px!important;height:${height}px!important;` +
    "position:absolute!important;top:0!important;left:0!important;" +
    "box-sizing:border-box!important;overflow:hidden!important;" +
    "transform:none!important;zoom:1!important}" +
    `.${PAGE_CLASS} .jp-KuusiMarkdownSlides-stage{box-shadow:none!important;` +
    `border-radius:0!important;margin:0!important;padding:0!important;` +
    `width:${width}px!important;height:${height}px!important;` +
    "max-width:none!important;max-height:none!important;" +
    "position:absolute!important;top:0!important;left:0!important;" +
    "transform:none!important;zoom:1!important}" +
    // One @page in mm (matches Mac “Manage Custom Sizes”).
    `@page{size:${pageWmm} ${pageHmm};margin:0}` +
    `@media print{` +
    `html,body{width:${width}px!important;min-width:${width}px!important;` +
    `max-width:${width}px!important;height:auto!important;background:#fff!important;` +
    "padding:0!important;margin:0!important}" +
    `.${PAGE_CLASS}{margin:0!important;padding:0!important;box-shadow:none;` +
    `width:${width}px!important;height:${height}px!important;` +
    "overflow:hidden!important;break-after:page;page-break-after:always;" +
    "break-inside:avoid;page-break-inside:avoid}" +
    `.${PAGE_CLASS}:last-child{break-after:auto;page-break-after:auto}` +
    `.${PAGE_CLASS} > *,.${PAGE_CLASS} .jp-KuusiMarkdownSlides-stage{` +
    `margin:0!important;padding:0!important;` +
    `top:0!important;left:0!important;right:auto!important;bottom:auto!important;` +
    `width:${width}px!important;height:${height}px!important;` +
    "transform:none!important;zoom:1!important}}" +
    // Bare body: JupyterLab body classes pull in chrome padding that shifts
    // the first paint downward on macOS Save as PDF.
    "</style></head><body>" +
    wrappers.join("") +
    "</body></html>";

  return { html, width, height };
};

/**
 * Open a same-origin print surface sized to the slide. Chrome's Save as PDF
 * often takes the window size when @page custom paper is ignored — matching
 * the design box keeps pages landscape and 1:1 with the stage.
 */
const openSlidesPrintSurface = (
  width: number,
  height: number,
): { win: Window; doc: Document; cleanup: () => void } | null => {
  const previousTitle = document.title;
  // Prefer a real popup so the print pipeline sees the slide aspect ratio.
  const popup = window.open(
    "",
    "kuusi-slides-print",
    `popup=yes,width=${Math.round(width)},height=${Math.round(height)}`,
  );

  if (popup?.document) {
    return {
      win: popup,
      doc: popup.document,
      cleanup: () => {
        document.title = previousTitle;
        try {
          popup.close();
        } catch {
          /* already closed */
        }
      },
    };
  }

  // Popup blocked: fall back to an on-page iframe with the same box.
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText =
    `position:fixed;left:0;top:0;width:${width}px;` +
    `height:${height}px;border:0;opacity:0;pointer-events:none;` +
    "visibility:hidden;";
  document.body.appendChild(frame);
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!win || !doc) {
    frame.remove();
    return null;
  }
  return {
    win,
    doc,
    cleanup: () => {
      document.title = previousTitle;
      frame.remove();
    },
  };
};

/**
 * Print every slide as laid out on the stage, as real text (the system
 * dialog's "Save as PDF" keeps it selectable and sharp when zoomed).
 * Resolves false when there is nothing to print.
 */
export const printSlidesVector = async (
  widget: IDocumentWidget,
  title: string,
): Promise<boolean> => {
  if (!(widget instanceof MarkdownSlidesDocumentWidget)) {
    return false;
  }

  const built = await buildSlidesPrintHtml(widget, title);

  if (!built) {
    return false;
  }

  const { print } = hostActions();

  if (print) {
    await print(title, built.html);
    return true;
  }

  const surface = openSlidesPrintSurface(built.width, built.height);
  if (!surface) {
    return false;
  }

  const { win, doc, cleanup } = surface;
  let cleanedUp = false;
  const finish = (): void => {
    if (cleanedUp) {
      return;
    }
    cleanedUp = true;
    cleanup();
  };

  doc.open();
  doc.write(built.html);
  doc.close();

  await waitForPrintAssets(doc);
  await new Promise((resolve) => window.setTimeout(resolve, 200));
  // Saved PDF name follows the top-level title in most browsers.
  document.title = title;
  try {
    win.document.title = title;
  } catch {
    /* cross-check only */
  }
  win.addEventListener("afterprint", finish, { once: true });
  win.focus();
  win.print();
  window.setTimeout(finish, 120_000);
  return true;
};
