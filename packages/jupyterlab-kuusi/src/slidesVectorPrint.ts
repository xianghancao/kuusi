import type { IDocumentWidget } from "@jupyterlab/docregistry";

import { MarkdownSlidesDocumentWidget } from "./markdownSlides/markdownSlidesWidget";

const PAGE_CLASS = "kuusi-vector-page";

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

/** Fonts a PDF can embed as real text (the system UI font cannot be). */
const PRINT_FONTS = `Arial, "Helvetica Neue", Helvetica, ${CJK_FALLBACK}, sans-serif`;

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

const buildSlidesPrintHtml = async (
  widget: MarkdownSlidesDocumentWidget,
  title: string,
): Promise<{ html: string; width: number; height: number } | null> => {
  const viewer = widget.content;
  const stage = viewer.stageNode;
  const host = slidesAppearanceHost(widget);
  const width = stage.offsetWidth;
  const height = stage.offsetHeight;

  if (width <= 0 || height <= 0 || viewer.slideCount === 0) {
    return null;
  }

  const wrappers: string[] = [];

  await viewer.forEachRenderedSlide(async () => {
    await nextFrame();
    await waitForImages(stage);

    const page = document.createElement("div");
    page.className = PAGE_CLASS;
    page.style.cssText =
      `width:${width}px;height:${height}px;overflow:hidden;position:relative;` +
      "flex:none;";

    const shell = copyHostShell(host);
    shell.style.cssText +=
      `;position:relative;width:${width}px;height:${height}px;margin:0;` +
      "overflow:hidden;background:transparent;";

    const clone = stage.cloneNode(true) as HTMLElement;
    clone.removeAttribute("id");
    clone.style.setProperty("transform", "none", "important");
    clone.style.setProperty("zoom", "1", "important");
    clone.style.setProperty("box-shadow", "none", "important");
    clone.style.setProperty("border-radius", "0", "important");
    clone.style.setProperty("margin", "0", "important");
    clone.style.setProperty("width", `${width}px`, "important");
    clone.style.setProperty("height", `${height}px`, "important");
    clone.style.setProperty("max-width", "none", "important");
    clone.style.setProperty("max-height", "none", "important");

    shell.appendChild(clone);
    page.appendChild(shell);
    wrappers.push(page.outerHTML);
  });

  if (wrappers.length === 0) {
    return null;
  }

  const root = document.documentElement;
  const attrs = Array.from(root.attributes)
    .map((a) => `${a.name}="${escapeAttr(a.value)}"`)
    .join(" ");
  const html =
    `<!doctype html><html ${attrs}><head><meta charset="utf-8">` +
    `<title>${escapeAttr(title)}</title><base href="${escapeAttr(location.href)}">` +
    styleSheetsHtml() +
    "<style>" +
    "html,body{margin:0;height:auto!important;overflow:visible!important;" +
    "-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
    `body{background:#e8e8e8!important;padding:24px 0;width:${width}px;min-width:${width}px}` +
    `html,body{--jp-content-font-family:${PRINT_FONTS}!important;--jp-ui-font-family:${PRINT_FONTS}!important}` +
    `.${PAGE_CLASS}{margin:0 auto 24px!important;box-shadow:0 1px 6px rgb(0 0 0 / 25%)}` +
    `.${PAGE_CLASS} .jp-KuusiMarkdownSlides-stage{box-shadow:none!important;border-radius:0!important}` +
    `@media print{@page{size:${width}px ${height}px;margin:0}` +
    "body{background:#fff!important;padding:0}" +
    `.${PAGE_CLASS}{margin:0!important;box-shadow:none;break-after:page;page-break-after:always}` +
    `.${PAGE_CLASS}:last-child{break-after:auto;page-break-after:auto}}` +
    `</style></head><body class="${escapeAttr(document.body.className)}">` +
    wrappers.join("") +
    "</body></html>";

  return { html, width, height };
};

/**
 * Print every slide as laid out on the stage, as real text (the system
 * dialog's "Save as PDF" keeps it selectable). Resolves false when there is
 * nothing to print.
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

  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText =
    `position:fixed;left:-10000px;top:0;width:${built.width}px;` +
    `height:${built.height}px;border:0;visibility:hidden;`;
  document.body.appendChild(frame);

  const win = frame.contentWindow;
  const doc = frame.contentDocument;

  if (!win || !doc) {
    frame.remove();
    return false;
  }

  const previousTitle = document.title;
  let cleanedUp = false;
  const cleanup = (): void => {
    if (cleanedUp) {
      return;
    }
    cleanedUp = true;
    document.title = previousTitle;
    frame.remove();
  };

  doc.open();
  doc.write(built.html);
  doc.close();

  await waitForPrintAssets(doc);
  await new Promise((resolve) => window.setTimeout(resolve, 100));
  document.title = title;
  win.addEventListener("afterprint", cleanup, { once: true });
  win.focus();
  win.print();
  window.setTimeout(cleanup, 120_000);
  return true;
};
