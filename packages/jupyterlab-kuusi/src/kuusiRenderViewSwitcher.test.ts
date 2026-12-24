import "./testDom";

import assert from "node:assert/strict";
import { it } from "node:test";

import type { JupyterFrontEnd } from "@jupyterlab/application";

import { getWorkspaceSpec } from "./kuusiRenderViews";
import { KuusiRenderViewSwitcherWidget } from "./kuusiRenderViewSwitcher";

it("keeps its buttons on a sync that changes nothing", () => {
  const executed: unknown[] = [];
  const app = {
    shell: {},
    commands: { execute: async (_id: string, args: unknown) => executed.push(args) },
  } as unknown as JupyterFrontEnd;
  const switcher = new KuusiRenderViewSwitcherWidget(app);
  const { renderViews } = getWorkspaceSpec("markdown");
  const sync = (path: string, views = renderViews) =>
    switcher.setViews(views, () => path, () => "mindmap", {
      kind: "markdown",
      factory: "Editor",
    });
  const button = () =>
    switcher.node.querySelector<HTMLButtonElement>('[data-view-id="article"]')!;

  sync("a.md");
  const first = button();
  sync("b.md");
  // A click is lost when the button is replaced between press and release.
  assert.equal(button(), first);

  first.click();
  assert.deepEqual(executed, [{ path: "b.md", viewId: "article" }]);

  sync("b.md", renderViews.slice(0, 2));
  assert.equal(switcher.node.querySelectorAll("[data-view-id]").length, 2);
  switcher.dispose();
});
