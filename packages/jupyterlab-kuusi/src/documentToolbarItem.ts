import type { IDocumentWidget } from "@jupyterlab/docregistry";
import type { Widget } from "@lumino/widgets";

const items = new WeakMap<IDocumentWidget, Map<string, Widget>>();

/**
 * Whether this document has the item. `toolbar.names()` does not tell: a
 * narrow toolbar moves its items to the "…" popup and no longer lists them.
 */
export const hasToolbarItem = (
  widget: IDocumentWidget,
  name: string,
): boolean => {
  const item = items.get(widget)?.get(name);
  return Boolean(item && !item.isDisposed);
};

/** The document's one item of this name, created the first time. */
export const toolbarItem = (
  widget: IDocumentWidget,
  name: string,
  create: () => Widget,
): Widget => {
  const known = items.get(widget) ?? new Map<string, Widget>();
  items.set(widget, known);
  const existing = known.get(name);

  if (existing && !existing.isDisposed) {
    return existing;
  }

  const item = create();
  known.set(name, item);
  return item;
};
