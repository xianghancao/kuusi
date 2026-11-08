import "../testDom";
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { promoteTrailingImagesForWrap } from "./promoteWrapImages";

const rootFrom = (html: string): HTMLElement => {
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
};

const tags = (root: HTMLElement): string[] =>
  Array.from(root.children).map((el) => {
    if (el.tagName === "P" && el.querySelector(":scope > img")) {
      return "P>img";
    }
    return el.tagName;
  });

describe("promoteTrailingImagesForWrap", () => {
  it("moves a trailing image paragraph after the heading", () => {
    const root = rootFrom(
      "<h1>Title</h1><ul><li>a</li></ul><p><img src='x.png'></p>",
    );
    promoteTrailingImagesForWrap(root);
    assert.deepEqual(tags(root), ["H1", "P>img", "UL"]);
  });

  it("leaves images that already precede the body alone", () => {
    const root = rootFrom(
      "<h1>Title</h1><p><img src='x.png'></p><ul><li>a</li></ul>",
    );
    promoteTrailingImagesForWrap(root);
    assert.deepEqual(tags(root), ["H1", "P>img", "UL"]);
  });

  it("moves several trailing figures", () => {
    const root = rootFrom(
      "<h2>Idea</h2><p>Text</p><figure><img src='a.png'></figure><figure><img src='b.png'></figure>",
    );
    promoteTrailingImagesForWrap(root);
    assert.deepEqual(tags(root), ["H2", "FIGURE", "FIGURE", "P"]);
  });

  it("does nothing when there is no trailing image", () => {
    const root = rootFrom("<h1>Title</h1><p>Only text</p>");
    promoteTrailingImagesForWrap(root);
    assert.deepEqual(tags(root), ["H1", "P"]);
  });
});
