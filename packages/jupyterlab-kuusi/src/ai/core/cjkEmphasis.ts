// Kuusi AI core — pure string logic, no @jupyterlab/* or @lumino/* imports.
//
// CommonMark only lets `**` close when the character before it is not punctuation,
// or the character after it is whitespace or punctuation. Chinese text rarely has
// spaces, so `**Credit portfolio（信贷组合）**可以…` — a `）` before the closing
// `**` and a letter after it — is not recognised as bold and shows its asterisks.
// (The same happens in JupyterLab's own Markdown cells; this only repairs what the
// chat displays, never the text that gets inserted into a document.)

const PUNCT = /\p{P}/u;
const SPACE = /\s/u;

/** Spans whose contents must be left alone. */
const PROTECTED = /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/;

const failsFlanking = (inner: string, before: string, after: string): boolean => {
  const first = inner[0] ?? "";
  const last = inner[inner.length - 1] ?? "";
  // Closing `**` cannot close: punctuation before it, a letter right after it.
  const closeBlocked =
    PUNCT.test(last) && after !== "" && !SPACE.test(after) && !PUNCT.test(after);
  // Opening `**` cannot open: punctuation after it, a letter right before it.
  const openBlocked =
    PUNCT.test(first) && before !== "" && !SPACE.test(before) && !PUNCT.test(before);
  return closeBlocked || openBlocked;
};

/** Turn `**bold**` spans that CommonMark would leave literal into `<strong>`. */
export const fixCjkEmphasis = (markdown: string): string =>
  markdown
    .split(PROTECTED)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part.replace(
            /\*\*([^\n*]+?)\*\*/g,
            (match: string, inner: string, offset: number, whole: string) => {
              if (inner.trim() !== inner) {
                return match; // not valid emphasis either way
              }
              const before = whole[offset - 1] ?? "";
              const after = whole[offset + match.length] ?? "";
              return failsFlanking(inner, before, after)
                ? `<strong>${inner}</strong>`
                : match;
            },
          ),
    )
    .join("");
