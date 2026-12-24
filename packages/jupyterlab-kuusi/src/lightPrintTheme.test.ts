import assert from "node:assert/strict";
import { it } from "node:test";

import { lightThemeUrl } from "./lightPrintTheme";

it("finds the light theme beside any loaded theme", () => {
  const light = "http://h/lab/api/themes/@jupyterlab/theme-light-extension/index.css";
  assert.equal(lightThemeUrl("http://h/lab/api/themes/@jupyterlab/theme-dark-extension/index.css"), light);
  assert.equal(lightThemeUrl("http://h/lab/api/themes/my-dark-theme/index.css?v=1"), light);
  assert.equal(lightThemeUrl("http://h/static/lab/style.css"), null);
});
