// Text helpers shared by both sides of the bridge. No VS Code or DOM here, so
// `node --test` can run them.
(function (root) {
  /** The one replaced range that turns `before` into `after`, or null. */
  const splice = (before, after) => {
    if (before === after) return null;
    const max = Math.min(before.length, after.length);
    let start = 0;
    while (start < max && before[start] === after[start]) start++;
    let end = 0;
    while (
      end < max - start &&
      before[before.length - 1 - end] === after[after.length - 1 - end]
    ) end++;
    // Never cut a surrogate pair (emoji, some CJK) in half.
    const high = (c) => c >= 0xd800 && c <= 0xdbff;
    const low = (c) => c >= 0xdc00 && c <= 0xdfff;
    if (start > 0 && high(before.charCodeAt(start - 1))) start--;
    if (end > 0 && low(before.charCodeAt(before.length - end))) end--;
    return {
      start,
      end: before.length - end,
      text: after.slice(start, after.length - end),
    };
  };

  /** Offset in LF text → line and column, the same in LF and CRLF files. */
  const position = (text, offset) => {
    let line = 0;
    let lineStart = 0;
    for (let i = text.indexOf("\n"); i !== -1 && i < offset; i = text.indexOf("\n", i + 1)) {
      line++;
      lineStart = i + 1;
    }
    return { line, character: offset - lineStart };
  };

  const toLF = (text) => text.replace(/\r\n/g, "\n");

  /**
   * Where to put a block of Markdown (LF text) for a cursor in `line`: after the
   * paragraph, table, list or fenced block the cursor is in, never inside it.
   * `text` brings the blank lines around it along.
   */
  const placeBlock = (source, line, block) => {
    const lines = source.split("\n");
    /** For every line, whether a fence, formula or front matter goes on after it. */
    const open = [];
    let fence = null;
    lines.forEach((text, i) => {
      if (fence) {
        if (fence.test(text)) fence = null;
      } else if (i === 0 && text.trimEnd() === "---") {
        fence = /^(---|\.\.\.)\s*$/;
      } else {
        const [, mark] = text.match(/^ {0,3}(`{3,}(?=[^`]*$)|~{3,}|\$\$(?!.*\$\$))/) ?? [];
        if (mark) fence = mark === "$$" ? /\$\$\s*$/ : new RegExp(`^ {0,3}${mark[0]}{${mark.length},}\\s*$`);
      }
      open.push(Boolean(fence));
    });

    let last = Math.min(Math.max(line, 0), lines.length - 1);
    while (last < lines.length - 1 && (open[last] || (lines[last].trim() && lines[last + 1].trim()))) last++;
    const start = lines.slice(0, last + 1).join("\n").length;
    const [before, after] = [source.slice(0, start), source.slice(start)];
    const lead = !before.trim() ? "" : /\n[ \t]*\n[ \t]*$/.test(before) ? "" : /\n[ \t]*$/.test(before) ? "\n" : "\n\n";
    const tail = !after.trim() ? (after.startsWith("\n") ? "" : "\n") : /^\n[ \t]*\n/.test(after) ? "" : "\n";
    return { start, text: `${lead}${block.trim()}${tail}` };
  };

  const api = { splice, position, toLF, placeBlock };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KuusiSync = api;
})(globalThis);
