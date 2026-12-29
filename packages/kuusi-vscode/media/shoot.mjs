// Pictures for the store page, the website and the tutorials, from a real
// VS Code with the packaged extension:
//   node media/shoot.mjs kuusi-vscode.vsix OUT [views|dark|zh|gif|ai …]
// "ai" asks the real Claude on this machine two small questions.
// "gif" writes numbered frames; media/gif.py makes the GIF.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { here, launch } from "../drive.mjs";

const [vsix, out, ...wanted] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const mod = process.platform === "darwin" ? "Meta" : "Control";
const NODE = ".jp-KuusiNotebookMindMap-cellNode";
const sample = (name) => readFileSync(join(here, "media", name), "utf8");

const open = async (file, text, { settings = {}, size = [1280, 800] } = {}) => {
  const profile = mkdtempSync(join(tmpdir(), "kvs-shoot-"));
  const cli = process.env.KUUSI_VSCODE_CLI ?? "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code";
  execFileSync(cli, [`--user-data-dir=${join(profile, "user")}`, `--extensions-dir=${join(profile, "ext")}`, "--install-extension", resolve(vsix)], { stdio: "ignore" });
  const v = await launch({
    "workbench.colorTheme": "Default Light Modern", "breadcrumbs.enabled": false, "editor.minimap.enabled": false,
    "window.commandCenter": false, "workbench.layoutControl.enabled": false, "workbench.activityBar.location": "hidden",
    "editor.wordWrap": "on", "editor.fontSize": 13, "editor.lineNumbers": "off", "editor.occurrencesHighlight": "off",
    "workbench.tips.enabled": false, "editor.renderLineHighlight": "none", "editor.scrollBeyondLastLine": false, ...settings,
  }, { [file]: text }, { profile, extension: null });
  await v.app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), size);
  await v.open(file);
  await v.page.keyboard.press(`${mod}+b`);
  await v.page.waitForTimeout(400);
  return v;
};
const openKuusi = async (v) => {
  await v.run("Kuusi: Open with Kuusi to the Side");
  const f = await v.kuusi();
  await f.waitForFunction(() => !document.getElementById("kuusi-loading"), null, { timeout: 30000 });
  for (let i = 0; i < 3; i++) await v.run("View: Increase Editor Width");
  await v.page.waitForTimeout(1200);
  return f;
};
const show = async (v, f, name) => {
  await f.locator(".jp-Document:not(.jp-KuusiMarkdownEditorDocument) .jp-KuusiRenderViewSwitcher-button", { hasText: name }).first().click();
  await v.page.waitForTimeout(1200);
  if (name === "Mind Map") await f.locator('[title^="Fit the whole map"]:visible').first().click();
  // The page with the table.
  if (name === "Slides") await f.locator(".jp-KuusiMarkdownSlides-navBtn:visible").nth(1).click();
  await v.page.waitForTimeout(900);
};
const shot = (v, name) => v.page.screenshot({ path: join(out, `${name}.png`) });

const jobs = {
  async views() {
    const v = await open("boreal-forest.md", sample("boreal-forest.md"));
    try {
      const f = await openKuusi(v);
      for (const name of ["Mind Map", "Article", "Slides", "Cards"]) {
        await show(v, f, name);
        await shot(v, name.toLowerCase().replace(" ", "-"));
      }
    } finally { await v.close(); }
  },
  async dark() {
    const v = await open("boreal-forest.md", sample("boreal-forest.md"), { settings: { "workbench.colorTheme": "Default Dark Modern" } });
    try {
      const f = await openKuusi(v);
      await show(v, f, "Mind Map");
      await shot(v, "mind-map-dark");
    } finally { await v.close(); }
  },
  async zh() {
    const v = await open("北方针叶林.md", sample("boreal-forest.zh.md"));
    try {
      const f = await openKuusi(v);
      for (const name of ["Mind Map", "Article"]) {
        await show(v, f, name);
        await shot(v, `zh-${name.toLowerCase().replace(" ", "-")}`);
      }
    } finally { await v.close(); }
  },
  async gif() {
    const v = await open("boreal-forest.md", sample("boreal-forest.md"), { size: [1100, 688] });
    let n = 0;
    const frame = async (ms) => shot(v, `frame-${String(n++).padStart(3, "0")}-${ms}`);
    try {
      const f = await openKuusi(v);
      await show(v, f, "Mind Map");
      await frame(1500);
      await v.page.locator(".monaco-editor .view-line", { hasText: "Hanging branches" }).click();
      await v.page.keyboard.press("End");
      await v.page.keyboard.press("End"); // The first one stops where the line wraps.
      await v.page.keyboard.press("Enter");
      await v.page.keyboard.press("Enter");
      for (const letter of "### Aspen") {
        await v.page.keyboard.type(letter);
        await v.page.waitForTimeout(140);
        await frame(140);
      }
      await v.page.waitForTimeout(900);
      await frame(1600);
      for (const name of ["Article", "Slides", "Cards", "Mind Map"]) {
        await show(v, f, name);
        await frame(1700);
      }
    } finally { await v.close(); }
  },
  async ai() {
    const v = await open("boreal-forest.md", sample("boreal-forest.md"));
    try {
      await v.page.locator(".monaco-editor .view-line", { hasText: "Hotter, drier" }).click().catch(() => {});
      await v.run("Kuusi: New AI Chat");
      const f = await v.kuusi();
      await f.waitForFunction(() => !document.getElementById("kuusi-loading"), null, { timeout: 30000 });
      await f.locator(".jp-KuusiAi-connectBtn.jp-mod-connected").waitFor({ state: "attached", timeout: 60000 });
      await f.locator(".jp-KuusiAi-input").fill("Compare the spruce and the pine in @boreal-forest.md as a small table: light, roots, fire. One short sentence before it, nothing after. Do not change any file.");
      await f.locator(".jp-KuusiAi-send").click();
      await f.locator(".jp-KuusiAi-log table").first().waitFor({ timeout: 90000 });
      await f.locator(".jp-KuusiAi-send.jp-mod-stop").waitFor({ state: "detached", timeout: 60000 }).catch(() => {});
      await v.page.waitForTimeout(1500);
      await f.locator(".jp-KuusiAi-block", { has: f.locator("table") }).last().hover();
      await v.page.waitForTimeout(300);
      await shot(v, "ai-chat");
    } finally { await v.close(); }
  },
};

setTimeout(() => process.exit(1), 150000).unref();
for (const name of wanted.length ? wanted : ["views", "dark", "zh", "gif"]) await jobs[name]();
process.exit(0);
