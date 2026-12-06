// Whether the view switcher (Article | Book | ...) shows a leading "Editor"
// segment. Read by kuusiRenderViewSwitcher.ts each time it rebuilds its
// buttons; defaults to hidden, since the tab bar already gets you back to
// the source. Single-document mode always shows it regardless — it has no
// tab bar, so the switcher is the only way back to the source.

import { Signal } from "@lumino/signaling";

let showEditorInSwitcher = false;
const changed = new Signal<unknown, boolean>({});

export const getShowEditorInSwitcher = (): boolean => showEditorInSwitcher;

export const setShowEditorInSwitcher = (raw: unknown): void => {
  const next = raw === true;
  if (next === showEditorInSwitcher) {
    return;
  }
  showEditorInSwitcher = next;
  changed.emit(showEditorInSwitcher);
};

export const onShowEditorInSwitcherChanged = (
  listener: () => void,
): { disconnect: () => void } => {
  const handler = (): void => listener();
  changed.connect(handler);
  return { disconnect: () => changed.disconnect(handler) };
};
