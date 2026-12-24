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

  const api = { splice, position, toLF };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KuusiSync = api;
})(globalThis);
