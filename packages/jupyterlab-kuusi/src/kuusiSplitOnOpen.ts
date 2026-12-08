// Whether switching from Editor to a View (the toolbar switcher) opens the
// view beside the editor (split) or as a plain tab next to it. Read once per
// open by kuusiSplitWorkspace.ts; DefaultOpenersManager pushes the setting in.

let splitViewOnOpen = true;

export const getSplitViewOnOpen = (): boolean => splitViewOnOpen;

export const setSplitViewOnOpen = (raw: unknown): void => {
  splitViewOnOpen = raw !== false;
};
