import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { inlineCellAttachments } from "./notebookMarkdownContext";

describe("inlineCellAttachments", () => {
  const attachments = {
    "3086c33e.png": { "image/png": "iVBORw0KGgo=" },
    "my pic.jpg": { "image/jpeg": ["/9j/", "4AAQ"] },
  };

  it("turns an attachment image into a data URI", () => {
    assert.equal(
      inlineCellAttachments("![shot](attachment:3086c33e.png)", attachments),
      "![shot](data:image/png;base64,iVBORw0KGgo=)",
    );
  });

  it("finds names written percent-encoded and joins array data", () => {
    assert.equal(
      inlineCellAttachments("![a](attachment:my%20pic.jpg)", attachments),
      "![a](data:image/jpeg;base64,/9j/4AAQ)",
    );
  });

  it("leaves unknown attachments and plain text alone", () => {
    assert.equal(
      inlineCellAttachments("![a](attachment:missing.png)", attachments),
      "![a](attachment:missing.png)",
    );
    assert.equal(inlineCellAttachments("no image", attachments), "no image");
    assert.equal(inlineCellAttachments("![a](attachment:x.png)", undefined), "![a](attachment:x.png)");
  });
});
