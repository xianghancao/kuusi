/**
 * Headings written with a line of `=` or `-` below the title (setext). Only a
 * title of one line counts: `---` under a longer paragraph is, more often than
 * not, meant as a rule.
 */

const UNDERLINE = /^ {0,3}(=+|-+)[ \t]*$/;
/** Lines that open something else than a paragraph. */
const NOT_A_TITLE = /^ {0,3}(?:[-+*>#|`~:=<]|\d+[.)]\s)|^ {4}|^\t|^\s*$/;

/** 1 or 2 when `lines[index]` is a title with its underline below, else null. */
export const setextLevelAt = (
  lines: readonly string[],
  index: number,
): 1 | 2 | null => {
  const title = lines[index];
  const underline = UNDERLINE.exec(lines[index + 1] ?? "");

  if (
    title === undefined ||
    !underline ||
    NOT_A_TITLE.test(title) ||
    (lines[index - 1] ?? "").trim().length > 0
  ) {
    return null;
  }

  return underline[1]!.startsWith("=") ? 1 : 2;
};
