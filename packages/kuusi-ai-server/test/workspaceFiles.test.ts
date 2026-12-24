import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { listFiles, resolveReferences } from "../src/workspaceFiles.js";
import { tempDir } from "./helpers.js";

const workspace = (t: TestContext): string => {
  const dir = tempDir(t);
  const root = path.join(dir, "root");
  for (const [name, text] of [
    ["outside.txt", "secret"],
    ["root/a b.md", "# A"],
    ["root/sub/b.py", "print(1)"],
    ["root/.git/config", "x"],
    ["root/node_modules/dep.js", "y"],
  ] as const) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return root;
};

test("lists files without the noise", (t) => {
  assert.deepEqual(listFiles(workspace(t)), ["a b.md", "sub/b.py"]);
});

test("a limit keeps the files at the top", (t) => {
  assert.deepEqual(listFiles(workspace(t), 1), ["a b.md"]);
  assert.deepEqual(listFiles(path.join(workspace(t), "missing")), []);
});

test("references become links to files of the workspace", (t) => {
  const root = workspace(t);
  const [first, second, ...rest] = resolveReferences(root, ["a b.md", "/sub/b.py", "a b.md"]);
  assert.deepEqual(rest, []);
  assert.equal(first?.name, "a b.md");
  assert.equal(first?.mimeType, "text/markdown");
  assert.equal(fs.readFileSync(fileURLToPath(first!.uri), "utf8"), "# A");
  assert.equal(second?.path, "sub/b.py");
});

test("nothing outside the workspace can be attached", (t) => {
  const root = workspace(t);
  const outside = path.join(path.dirname(root), "outside.txt");
  const references: unknown[] = ["../outside.txt", "sub/../../outside.txt", outside, "sub", "", null, 7];
  if (process.platform !== "win32") {
    fs.symlinkSync(outside, path.join(root, "link.txt"));
    references.push("link.txt");
  }
  assert.deepEqual(resolveReferences(root, references), []);
  assert.deepEqual(resolveReferences(root, "a b.md"), []);
});
