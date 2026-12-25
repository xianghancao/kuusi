import assert from "node:assert/strict";
import { test } from "node:test";

import { nameHost } from "./nameHost";

test("the guide names the program it is in", () => {
  for (const [text, expected] of [
    ["Restart the Jupyter server (or JupyterLab) so PATH", "Restart VS Code so PATH"],
    ["Set these before you start `jupyter lab` — Kuusi", "Set these before you start VS Code — Kuusi"],
    ["set CURSOR_API_KEY for the Jupyter process)", "set CURSOR_API_KEY for VS Code)"],
    ["Same environment as JupyterLab", "Same environment as VS Code"],
    ["Jupyter must see Node", "VS Code must see Node"],
    ["Run `claude` once", "Run `claude` once"],
  ]) {
    assert.equal(nameHost(text!, "VS Code"), expected);
  }
});
