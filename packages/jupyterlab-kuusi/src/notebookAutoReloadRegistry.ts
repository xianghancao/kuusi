import { Signal } from "@lumino/signaling";

type AutoReloadListener = {
  syncPolling: () => void;
  refreshLastModified: () => void;
};

const enabledByPath = new Map<string, boolean>();
const listenersByPath = new Map<string, Set<AutoReloadListener>>();

export const notebookAutoReloadChanged = new Signal<
  unknown,
  { path: string; enabled: boolean }
>({});

/**
 * Kuusi Settings → Notebook / Markdown: what a file starts as. Notebooks and
 * Markdown have their own default (there is no longer a per-file switch).
 */
let notebookDefaultEnabled = true;
let markdownDefaultEnabled = true;

const isMarkdownPath = (path: string): boolean =>
  path.toLowerCase().endsWith(".md");

const defaultForPath = (path: string): boolean =>
  isMarkdownPath(path) ? markdownDefaultEnabled : notebookDefaultEnabled;

export const getNotebookAutoReloadEnabled = (path: string): boolean =>
  enabledByPath.get(path) ?? defaultForPath(path);

export const getNotebookAutoReloadDefault = (): boolean => notebookDefaultEnabled;

export const getMarkdownAutoReloadDefault = (): boolean => markdownDefaultEnabled;

/** Notify open views of the matching kind that have no explicit per-file choice. */
const applyDefaultChange = (
  matches: (path: string) => boolean,
  enabled: boolean,
): void => {
  for (const [path, listeners] of listenersByPath) {
    if (enabledByPath.has(path) || !matches(path)) {
      continue;
    }

    for (const listener of listeners) {
      listener.syncPolling();
    }

    notebookAutoReloadChanged.emit({ path, enabled });
  }
};

/** Change the notebook default. Open notebook views follow at once. */
export const setNotebookAutoReloadDefault = (enabled: boolean): void => {
  if (notebookDefaultEnabled === enabled) {
    return;
  }

  notebookDefaultEnabled = enabled;
  applyDefaultChange((path) => !isMarkdownPath(path), enabled);
};

/** Change the Markdown default. Open Markdown views follow at once. */
export const setMarkdownAutoReloadDefault = (enabled: boolean): void => {
  if (markdownDefaultEnabled === enabled) {
    return;
  }

  markdownDefaultEnabled = enabled;
  applyDefaultChange(isMarkdownPath, enabled);
};

export const setNotebookAutoReloadEnabled = (
  path: string,
  enabled: boolean,
): void => {
  const previous = getNotebookAutoReloadEnabled(path);

  // Remember an explicit choice even when it equals the default, so a later
  // change of the default does not override it.
  enabledByPath.set(path, enabled);

  if (previous === enabled) {
    return;
  }

  for (const listener of listenersByPath.get(path) ?? []) {
    listener.syncPolling();
  }

  notebookAutoReloadChanged.emit({ path, enabled });
};

/** After a local save, every open view for the path must bump its disk clock. */
const syncingPaths = new Set<string>();

export const syncNotebookAutoReloadLastModified = (path: string): void => {
  // A listener's refresh reports back through onLastModified, which lands here
  // again; without the guard every refresh re-enters the loop forever.
  if (syncingPaths.has(path)) {
    return;
  }

  syncingPaths.add(path);

  try {
    for (const listener of listenersByPath.get(path) ?? []) {
      listener.refreshLastModified();
    }
  } finally {
    syncingPaths.delete(path);
  }
};

export const registerNotebookAutoReloadListener = (
  path: string,
  listener: AutoReloadListener,
): (() => void) => {
  let bucket = listenersByPath.get(path);

  if (!bucket) {
    bucket = new Set();
    listenersByPath.set(path, bucket);
  }

  bucket.add(listener);

  return () => {
    bucket?.delete(listener);

    if (bucket?.size === 0) {
      listenersByPath.delete(path);
    }
  };
};
