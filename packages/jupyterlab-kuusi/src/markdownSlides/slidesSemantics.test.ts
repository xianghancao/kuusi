import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { toSlideUnit } from "./slidesSemantics";

describe("toSlideUnit speaker notes", () => {
  it("pulls a ::: note block out of the rendered body", () => {
    const unit = toSlideUnit(
      [
        "# Title",
        "",
        "Body text.",
        "",
        "::: note",
        "Remember to mention the roadmap.",
        ":::",
        "",
        "More body.",
      ].join("\n"),
    );

    assert.equal(unit.notes, "Remember to mention the roadmap.");
    assert.ok(!unit.source.includes("::: note"));
    assert.ok(!unit.source.includes("roadmap"));
    assert.ok(unit.source.includes("Body text."));
    assert.ok(unit.source.includes("More body."));
  });

  it("joins several note blocks with a blank line", () => {
    const unit = toSlideUnit(
      [
        "# Title",
        "::: note",
        "First note.",
        ":::",
        "Body.",
        "::: note",
        "Second note.",
        ":::",
      ].join("\n"),
    );

    assert.equal(unit.notes, "First note.\n\nSecond note.");
  });

  it("leaves notes undefined when there is no note block", () => {
    const unit = toSlideUnit("# Title\n\nBody text.");

    assert.equal(unit.notes, undefined);
  });

  it("does not treat an empty note block as a note", () => {
    const unit = toSlideUnit(["# Title", "::: note", ":::"].join("\n"));

    assert.equal(unit.notes, undefined);
    assert.ok(!unit.source.includes("::: note"));
  });
});
