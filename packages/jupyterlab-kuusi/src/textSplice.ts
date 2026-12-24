import type { ISharedText } from "@jupyter/ydoc";

export type TextSplice = { start: number; end: number; text: string };

const isHighSurrogate = (code: number): boolean =>
  code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code: number): boolean =>
  code >= 0xdc00 && code <= 0xdfff;

/** The one replaced range that turns `before` into `after`, or null if equal. */
export const textSplice = (
  before: string,
  after: string,
): TextSplice | null => {
  if (before === after) {
    return null;
  }

  const max = Math.min(before.length, after.length);
  let start = 0;
  while (start < max && before[start] === after[start]) {
    start += 1;
  }

  let tail = 0;
  while (
    tail < max - start &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail += 1;
  }

  // Never cut an emoji or a rare CJK character in half.
  if (start > 0 && isHighSurrogate(before.charCodeAt(start - 1))) {
    start -= 1;
  }
  if (tail > 0 && isLowSurrogate(before.charCodeAt(before.length - tail))) {
    tail -= 1;
  }

  return {
    start,
    end: before.length - tail,
    text: after.slice(start, after.length - tail),
  };
};

/**
 * Make `shared` hold `text` by changing only the part that differs. Unlike
 * `setSource()`, an editor on the same document keeps its caret.
 */
export const updateSharedText = (shared: ISharedText, text: string): void => {
  const splice = textSplice(shared.getSource(), text);

  if (splice) {
    shared.updateSource(splice.start, splice.end, splice.text);
  }
};
