// End-to-end checks in a real VS Code: node packages/kuusi-vscode/check.mjs [group…]
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { basename, delimiter, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { strFromU8, unzipSync } from "fflate";
import { here, launch } from "./drive.mjs";

const mod = process.platform === "darwin" ? "Meta" : "Control";
const shots = process.env.KUUSI_SHOTS;
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail === "" ? "" : ` — ${detail}`}`);
};
const until = async (test, ms = 6000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await test()) return true; await new Promise((r) => setTimeout(r, 80)); }
  return false;
};
const NODE = ".jp-KuusiNotebookMindMap-cellNode";
/** The source editor behind the view has the same buttons: never pick those. */
const viewButton = (f, name) => f.locator(".jp-Document:not(.jp-KuusiMarkdownEditorDocument) .jp-KuusiRenderViewSwitcher-button", { hasText: name }).first();
const openView = async (v, name) => {
  await v.open(name);
  await v.run("Kuusi: Open with Kuusi to the Side");
  const f = await v.kuusi();
  await f.waitForFunction(() => window.kuusiHost && !document.getElementById("kuusi-loading"), null, { timeout: 30000 });
  await viewButton(f, "Mind Map").click({ delay: 80 });
  await f.locator(NODE).first().waitFor({ timeout: 30000 });
  return f;
};
/** Append text to a mind map node the way a person does. */
const editNode = async (v, f, text, add) => {
  const node = f.locator(NODE, { hasText: text }).first();
  await node.dblclick();
  const cm = node.locator(".cm-content").first();
  await cm.waitFor({ state: "visible", timeout: 5000 });
  await cm.click();
  await v.page.keyboard.press(`${mod}+End`);
  await v.page.keyboard.press("End");
  await v.page.keyboard.type(add, { delay: 25 });
};
const isDirty = (v, name) => v.page.locator(`.tab.dirty[data-resource-name="${name}"]`).count().then((n) => n > 0);

/**
 * A folder for PATH in which the test agent of kuusi-ai-server is Claude: a real
 * program behind real ACP, but no account and no model.
 */
const fakeAgent = () => {
  const bin = mkdtempSync(join(tmpdir(), "kvs-agent-"));
  const agent = join(here, "../kuusi-ai-server/test/fakeAgent.mjs");
  const isWindows = process.platform === "win32";
  writeFileSync(join(bin, isWindows ? "claude-agent-acp.cmd" : "claude-agent-acp"),
    isWindows ? `@"${process.execPath}" "${agent}" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${agent}" "$@"\n`, { mode: 0o755 });
  return bin;
};
const chatIn = async (v, not) => {
  let found;
  await until(async () => {
    for (const frame of v.page.frames()) {
      if (frame !== not && await frame.evaluate(() => Boolean(window.kuusiHost?.boot.chat) && !document.getElementById("kuusi-loading")).catch(() => false)) return (found = frame);
    }
  }, 40000);
  if (!found) throw new Error("no chat");
  return found;
};
/** Windows also has short names (RUNNER~1) and drive letters in either case. */
const sameFolder = (a, b) => {
  const [one, two] = [a, b].map((path) => realpathSync.native(path));
  return process.platform === "win32" ? one.toLowerCase() === two.toLowerCase() : one === two;
};
const connected = (f) => until(() => f.locator(".jp-KuusiAi-connectBtn.jp-mod-connected").count().then(Boolean), 20000);
const sayTo = async (v, f, text) => {
  await f.locator(".jp-KuusiAi-input").fill(text);
  await f.locator(".jp-KuusiAi-send").click();
  // VS Code looks four times a second which panel has the focus.
  await v.page.waitForTimeout(400);
};
const shown = (f, text) => until(() => f.locator(".jp-KuusiAi-log", { hasText: text }).count().then(Boolean), 15000);
const insertTable = async (f) => {
  const block = f.locator(".jp-KuusiAi-block", { hasText: "Oulu" }).last();
  await block.hover();
  await block.locator(".jp-KuusiAi-insert").click();
};

const groups = {
  async sync() {
    const original = "# Title 标题\r\n\r\nIntro 🌲 text.\r\n\r\n## Alpha\r\n\r\nalpha body\r\n\r\n\r\n## Beta\r\n\r\n* star list\r\n- dash list\r\n\r\ntrailing  \r\n";
    const v = await launch({}, { "crlf.md": original });
    const disk = () => readFileSync(join(v.work, "crlf.md"), "utf8");
    try {
      const f = await openView(v, "crlf.md");
      await v.page.waitForTimeout(1500);
      check("opening changes nothing", !(await isDirty(v, "crlf.md")) && disk() === original);

      await f.locator(NODE).first().click();
      await v.page.keyboard.press(`${mod}+s`);
      await v.page.waitForTimeout(1200);
      check("Save without an edit keeps the file as it was", !(await isDirty(v, "crlf.md")) && disk() === original, JSON.stringify(disk()).slice(-90));

      await v.page.locator(".monaco-editor .view-line").last().click();
      await v.page.keyboard.press(`${mod}+End`);
      await v.page.keyboard.type("## FromEditor", { delay: 20 });
      check("typing in the editor reaches the view", await until(() => f.locator(NODE, { hasText: "FromEditor" }).count().then(Boolean)));

      await editNode(v, f, "Alpha", " plus甲🌳");
      check("editing a node marks the file unsaved", await until(() => isDirty(v, "crlf.md")));
      check("nothing is written before Save", disk() === original);
      await v.page.waitForTimeout(1000);
      await v.page.keyboard.press(`${mod}+s`);
      check("Save from the view writes the file", await until(() => disk() !== original));
      await v.page.waitForTimeout(500);
      console.log("  disk:", JSON.stringify(disk()));
      const lines = (s) => s.split("\r\n");
      const added = lines(disk()).filter((l) => !lines(original).includes(l));
      check("only the edited lines differ", added.length === 2 && added.some((l) => l.includes("plus甲🌳")) && added.some((l) => l.includes("FromEditor")), JSON.stringify(added));
      check("line endings stay CRLF", !/[^\r]\n/.test(disk()));

      await v.page.locator(".monaco-editor .view-line").first().click();
      for (let i = 0; i < 60; i++) await v.page.keyboard.press(`${mod}+z`);
      await v.page.waitForTimeout(600);
      await v.page.keyboard.press(`${mod}+s`);
      check("Undo in VS Code gets back to the original", await until(() => disk() === original), JSON.stringify(disk()).slice(0, 200));
      check("the view follows Undo", await until(async () => !(await f.locator(NODE, { hasText: "FromEditor" }).count())));
    } finally { if (shots) await v.page.screenshot({ path: `${shots}/sync.png` }); await v.close(); }
  },

  // Typing at the speed of a person, with pauses: a sync falls between letters.
  async typing() {
    const v = await launch({ "editor.quickSuggestions": { other: "off", comments: "off", strings: "off" } }, { "t.md": "# Test\n\n", "n.md": "# Test\n\n## Alpha\n\nbody\n" });
    const disk = (name) => readFileSync(join(v.work, name), "utf8");
    const pauses = [90, 160, 130, 240, 110, 300, 180, 140, 400, 120, 200, 270, 150];
    const typeSlowly = async (text) => { let i = 0; for (const c of text) { await v.page.keyboard.type(c); await v.page.waitForTimeout(pauses[i++ % pauses.length]); } };
    try {
      await openView(v, "t.md");
      await v.page.locator(".monaco-editor .view-line").last().click();
      await v.page.keyboard.press(`${mod}+End`);
      const typed = "## Chapter1 with some words 第一章 ends here";
      await typeSlowly(typed);
      await v.page.keyboard.press(`${mod}+s`);
      await v.page.waitForTimeout(600);
      check("typing in the editor is not disturbed", disk("t.md") === `# Test\n\n${typed}`, JSON.stringify(disk("t.md")));
    } finally { if (shots) await v.page.screenshot({ path: `${shots}/typing.png` }); await v.close(); }
  },

  async typingInView() {
    const v = await launch({}, { "n.md": "# Test\n\n## Alpha\n\nbody\n" });
    const pauses = [90, 160, 130, 240, 110, 300, 180, 140, 400, 120];
    try {
      const f = await openView(v, "n.md");
      await editNode(v, f, "Alpha", "");
      const typed = "Chapter1 with some words";
      let i = 0; for (const c of typed) { await v.page.keyboard.type(c); await v.page.waitForTimeout(pauses[i++ % pauses.length]); }
      await v.page.keyboard.press(`${mod}+s`);
      await v.page.waitForTimeout(800);
      const text = readFileSync(join(v.work, "n.md"), "utf8");
      check("typing in a node is not disturbed", text.replace(/\n+/g, "\n") === `# Test\n## Alpha\nbody\n${typed}\n`, JSON.stringify(text));
    } finally { await v.close(); }
  },

  async undo() {
    const original = "# One\n\n## Alpha\n\nalpha body\n\n## Beta\n\nbeta body\n";
    const v = await launch({}, { "u.md": original });
    const disk = () => readFileSync(join(v.work, "u.md"), "utf8");
    try {
      const f = await openView(v, "u.md");
      await editNode(v, f, "Alpha", "QUICK");
      await v.page.keyboard.press(`${mod}+s`);
      check("Save right after typing keeps the last letter", await until(() => disk().includes("QUICK"), 3000), JSON.stringify(disk()));
      await v.page.keyboard.type("MORE", { delay: 25 });
      await v.page.waitForTimeout(500);
      await v.page.keyboard.press("Escape");
      await v.page.waitForTimeout(300);
      for (let i = 0; i < 20; i++) { await v.page.keyboard.press(`${mod}+z`); await v.page.waitForTimeout(60); }
      await v.page.waitForTimeout(500);
      await v.page.keyboard.press(`${mod}+s`);
      check("Undo in the view undoes the typing", await until(() => disk() === original, 3000), JSON.stringify(disk()));
      await editNode(v, f, "Alpha", " x");
      await v.page.waitForTimeout(600);
      await v.page.locator(".monaco-editor .view-line").first().click();
      for (let i = 0; i < 6; i++) await v.page.keyboard.press(`${mod}+z`);
      check("a node changed from outside comes back", await until(() => f.evaluate((n) => ["Alpha", "Beta"].every((t) => [...document.querySelectorAll(n)].some((e) => e.textContent.includes(t) && e.getClientRects().length)), NODE)));
      check("the map is not scrolled out of place", await f.evaluate(() => { const e = document.querySelector(".jp-KuusiNotebookMindMap-viewport"); return e.scrollLeft === 0 && e.scrollTop === 0; }));
    } finally { if (shots) await v.page.screenshot({ path: `${shots}/undo.png` }); await v.close(); }
  },

  async views() {
    const v = await launch({}, { "img.md": "# Pictures\n\n![logo](assets/kuusi-logo.svg)\n\n## Next\n\ntext $x^2$\n" });
    try {
      const f = await openView(v, "img.md");
      check("a relative image loads", await until(() => f.evaluate(() => [...document.images].some((i) => i.src.includes("kuusi-logo") && i.naturalWidth > 0))));
      for (const [name, content] of [["Article", ".jp-KuusiArticle-paper"], ["Slides", ".jp-KuusiMarkdownSlides-slide"], ["Cards", ".jp-KuusiCard-front"], ["Mind Map", NODE]]) {
        await viewButton(f, name).click({ delay: 80 });
        const ok = await until(() => f.locator(`${content}:visible`).count().then(Boolean), 10000);
        await v.page.waitForTimeout(600);
        if (shots) await v.page.screenshot({ path: `${shots}/view-${name.replace(" ", "")}.png` });
        check(`${name} shows`, ok);
      }
      await f.locator(NODE).first().click();
      for (const [key, selector, what] of [[`${mod}+p`, ".quick-input-widget:visible", "Quick Open"], [`${mod}+Shift+p`, ".quick-input-widget:visible", "Command Palette"]]) {
        await v.page.keyboard.press(key);
        check(`${what} opens from the view`, await until(() => v.page.locator(selector).count().then(Boolean), 2500));
        await v.page.keyboard.press("Escape"); await v.page.waitForTimeout(300);
        await f.locator(NODE).first().click();
      }
      await f.locator(NODE).first().click({ position: { x: 20, y: 10 } });
      await f.evaluate(() => document.activeElement.blur());
      const side = v.page.locator(".part.sidebar"); const before = await side.isVisible();
      await v.page.keyboard.press(`${mod}+b`); await v.page.waitForTimeout(500);
      const lab = await f.evaluate(() => document.querySelector("#jp-left-stack")?.getBoundingClientRect().width ?? 0);
      check("Cmd/Ctrl+B toggles VS Code's side bar, not JupyterLab's", before !== (await side.isVisible()) && lab === 0, `lab panel ${lab}px`);
    } finally { await v.close(); }
  },

  // What the panel cannot do itself: files are saved and pages printed by VS Code.
  async export() {
    const v = await launch({ "workbench.secondarySideBar.defaultVisibility": "hidden" }, { "e.md": "# Export 导出\n\n![logo](assets/kuusi-logo.svg)\n\ntext $x^2 + \\frac{1}{2}$\n\n```python\ndef f(x):\n    return x + 1  # note\n```\n\n## Second\n\nmore\n" });
    const chromium = (await import("playwright")).chromium;
    try {
      // Answer the Save dialog and catch the browser, instead of showing them.
      await v.app.evaluate(({ dialog, shell }, dir) => {
        globalThis.opened = [];
        dialog.showSaveDialog = async (...a) => ({ canceled: false, filePath: `${dir}/out-${(a.at(-1).defaultPath ?? "").split(/[\\/]/).pop()}` });
        shell.openExternal = async (url) => { globalThis.opened.push(url); };
        shell.openPath = async (url) => { globalThis.opened.push(url); return ""; };
      }, v.work);
      const f = await openView(v, "e.md");
      const choose = async (view, item) => {
        await viewButton(f, view).click({ delay: 80 });
        await v.page.waitForTimeout(2000);
        const inBar = f.locator("button:visible", { hasText: /^Export$/ });
        if (!(await inBar.count())) { await f.locator(".jp-Toolbar-responsive-opener:visible").first().click(); await v.page.waitForTimeout(400); }
        await f.locator("button", { hasText: /^Export$/ }).last().click();
        await f.locator(":visible", { hasText: new RegExp(`^${item}`) }).last().click();
      };
      const printed = async (count) => {
        await until(async () => (await v.app.evaluate(() => globalThis.opened.length)) >= count, 12000);
        const url = (await v.app.evaluate(() => globalThis.opened)).at(-1);
        return url && (url.startsWith("file:") ? fileURLToPath(url) : url);
      };
      const browser = await chromium.launch();
      for (const [index, view] of ["Article", "Slides"].entries()) {
        await choose(view, "PDF");
        const file = await printed(index + 1);
        check(`${view} PDF opens a page to print`, Boolean(file), file && basename(file));
        if (!file) continue;
        const html = readFileSync(file, "utf8");
        const page = await browser.newPage();
        const failures = [];
        page.on("requestfailed", (r) => failures.push(r.url().slice(0, 120)));
        await page.addInitScript(() => { window.print = () => { window.askedToPrint = true; }; });
        await page.goto(pathToFileURL(file).href);
        const asked = await page.waitForFunction(() => window.askedToPrint, null, { timeout: 5000 }).then(() => true, () => false);
        const images = await page.evaluate(() => [...document.images].map((i) => i.naturalWidth > 0));
        const outside = html.match(/vscode-cdn\.net|vscode-webview/g)?.length ?? 0;
        check(`${view} page prints itself, with its picture`, asked && images.length > 0 && images.every(Boolean) && !failures.length && !outside, JSON.stringify({ asked, images, failures, outside }));
        if (view === "Article") {
          // VS Code is dark here; paper is not.
          const contrast = await page.evaluate(() => {
            const light = (color) => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = color; c.fillRect(0, 0, 1, 1); const [r, g, b] = c.getImageData(0, 0, 1, 1).data; return (0.3 * r + 0.6 * g + 0.1 * b) / 255; };
            const style = (e) => getComputedStyle(e);
            const code = [...document.querySelectorAll("pre, pre *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()));
            return { page: light(style(document.querySelector(".jp-KuusiArticle-pageSheet")).backgroundColor), text: light(style(document.querySelector(".jp-RenderedMarkdown p")).color), code: Math.max(...code.map((e) => light(style(e).color))) };
          });
          check("a dark theme prints dark text on white", contrast.page > 0.95 && contrast.text < 0.4 && contrast.code < 0.65, JSON.stringify(contrast));
        }
        const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, path: shots ? `${shots}/${view}.pdf` : undefined });
        if (shots) await page.screenshot({ path: `${shots}/print-${view}.png` });
        check(`${view} PDF has content`, pdf.length > 5000, `${Math.round(pdf.length / 1024)} KB`);
      }
      await browser.close();
      for (const [view, item, name, magic] of [["Article", "PNG", ".png", "\x89PNG"], ["Article", "HTML", ".html", "<!"]]) {
        await choose(view, item);
        await v.page.waitForTimeout(700);
        const go = f.locator("button:visible", { hasText: /^Download$/ });
        let file;
        const found = () => { file = readdirSync(v.work).find((n) => n.startsWith("out-") && n.endsWith(name)); return Boolean(file); };
        if (!(await until(found, 5000)) && (await go.count())) { await go.last().click(); await until(found, 5000); }
        check(`${item} export saves a file`, file !== undefined && readFileSync(join(v.work, file), "latin1").slice(0, 200).toLowerCase().includes(magic.toLowerCase()), file);
      }
      const exports = await f.evaluate(() => [...document.querySelectorAll(".jp-Document:not(.lm-mod-hidden) .jp-KuusiRenderExport, .jp-Toolbar-responsive-popup .jp-KuusiRenderExport")].filter((e) => e.getClientRects().length && /^Export/.test(e.textContent)).length);
      check("the toolbar has one Export button", exports <= 1, `${exports}`);
    } finally { if (shots) await v.page.screenshot({ path: `${shots}/export.png` }); await v.close(); }
  },

  // Every heading is a node, with or without blank lines, read or typed.
  async headings() {
    const original = "abc\n===\n## Chapter\n<div>\n# not one\n</div>\n\n### ddd\n";
    const v = await launch({}, { "h.md": original });
    const disk = () => readFileSync(join(v.work, "h.md"), "utf8");
    try {
      const f = await openView(v, "h.md");
      const nodes = () => f.locator(`${NODE}:visible`).count();
      check("headings without blank lines are nodes", await until(async () => (await nodes()) === 3), `${await nodes()}`);
      if (shots) await v.page.screenshot({ path: `${shots}/headings.png` });
      await f.locator(NODE).first().click();
      await v.page.keyboard.press(`${mod}+s`);
      await v.page.waitForTimeout(1000);
      check("showing and saving them changes nothing", disk() === original, JSON.stringify(disk()));
      await editNode(v, f, "ddd", "");
      for (const c of "\n## Four\n### Five") { await (c === "\n" ? v.page.keyboard.press("Enter") : v.page.keyboard.type(c)); await v.page.waitForTimeout(60); }
      await v.page.waitForTimeout(500);
      check("a node stays whole while typing in it", (await nodes()) === 3, `${await nodes()}`);
      await v.page.keyboard.press("Escape");
      check("headings typed in a node become nodes when it is left", await until(async () => (await nodes()) === 5), `${await nodes()}`);
      await v.page.keyboard.press(`${mod}+s`);
      check("and all of them are saved", await until(() => ["abc", "===", "## Chapter", "# not one", "### ddd", "## Four", "### Five"].every((h) => disk().split("\n").includes(h))), JSON.stringify(disk()));
    } finally { await v.close(); }
  },

  // The Insert menu: a page each for what used to be buttons of their own.
  async insert() {
    const v = await launch({}, { "i.md": "# Insert\n\ntext\n" });
    const disk = () => readFileSync(join(v.work, "i.md"), "utf8");
    try {
      const f = await openView(v, "i.md");
      const bar = () => f.evaluate(() => [...document.querySelectorAll(".jp-KuusiNotebookMindMap-format-toolbar")].filter((e) => e.getClientRects().length).map((e) => [...e.querySelectorAll(":scope > .jp-KuusiFormatDropdown > button")].map((b) => b.textContent).join()).at(-1));
      check("the bar has four buttons", /^\+ Insert,Aa,(H1|Body),List$/.test(await bar()), await bar());
      const node = f.locator(NODE).first();
      const pick = async (page, choose) => {
        await node.locator(".cm-content").first().click();
        await v.page.keyboard.press(`${mod}+End`);
        await v.page.keyboard.press("Enter");
        await v.page.keyboard.press("Enter");
        await f.locator("button:visible", { hasText: "+ Insert" }).first().click();
        const menu = f.locator(".jp-KuusiFormatInsert-menu.is-open");
        await menu.waitFor({ timeout: 4000 });
        await menu.locator(".jp-KuusiSecondaryMenu-tab", { hasText: page }).click();
        await v.page.waitForTimeout(250);
        if (shots) await v.page.screenshot({ path: `${shots}/insert-${page}.png` });
        const box = await menu.boundingBox();
        const room = await f.evaluate(() => innerWidth);
        const left = box.x - (await (await f.frameElement()).boundingBox()).x;
        if (left < 0 || left + box.width > room + 1) check(`the ${page} page fits the panel`, false, `${Math.round(left)}–${Math.round(left + box.width)} of ${room}`);
        await choose(menu);
        await v.page.waitForTimeout(350);
        check(`${page}: the menu closes and typing goes on`, !(await menu.count()) && await f.evaluate(() => Boolean(document.activeElement?.closest(".cm-content"))));
      };
      await node.dblclick();
      await pick("Common", (m) => m.locator("button", { hasText: "Quote" }).click({ delay: 60 }));
      await v.page.keyboard.type("cited");
      await pick("Table", (m) => m.locator('[data-row="2"][data-col="3"]').click());
      await pick("Math", (m) => m.locator('button[title*="frac"]').first().click());
      await pick("Image", (m) => m.locator("button", { hasText: "<img" }).click());
      await pick("Links", (m) => m.locator("button", { hasText: "[link]" }).click());
      await v.page.keyboard.press(`${mod}+s`);
      await v.page.waitForTimeout(1000);
      const text = disk();
      check("everything arrived in the file", [/^> cited$/m, /\|.*\|.*\|.*\|/, /\\frac/, /<img /, /\[.*\]\(https/].every((r) => r.test(text)), JSON.stringify(text));
    } finally { await v.close(); }
  },

  // Kuusi Settings, and that they outlive an update of the extension.
  async settings() {
    // Installed extensions live in a folder named after their version.
    const versions = mkdtempSync(join(tmpdir(), "kvs-ext-"));
    const install = (name) => { const to = join(versions, name); cpSync(here, to, { recursive: true }); return to; };
    const views = (f) => f.evaluate(() => [...document.querySelectorAll(".jp-KuusiRenderViewSwitcher")].filter((e) => e.getClientRects().length).at(-1)?.innerText.split(/\s*\n\s*/).join(","));
    const files = { "one.md": "# One\n\ntext\n", "two.md": "# Two\n\ntext\n" };
    let v = await launch({}, files, { extension: install("kuusi-1.0.0") });
    try {
      const online = [];
      v.page.on("request", (r) => { if (/pypi\.org|api\.github\.com|raw\.githubusercontent\.com/.test(r.url())) online.push(r.url()); });
      const one = await openView(v, "one.md");
      await viewButton(one, "Article").click({ delay: 80 });
      const seen = new Set(v.page.frames());
      await v.page.locator(".monaco-editor .view-line").first().click();
      await v.open("two.md");
      await v.run("Kuusi: Open with Kuusi to the Side");
      let two;
      await until(async () => { for (const x of v.page.frames()) if (!seen.has(x) && (await x.evaluate(() => Boolean(window.kuusiHost) && !document.getElementById("kuusi-loading")).catch(() => false))) { two = x; return true; } return false; }, 20000);
      await v.page.waitForTimeout(1000);
      check("the panel's gear opens the settings", await (async () => { await v.page.locator('.editor-actions .codicon-gear:visible').last().click(); return until(() => two.locator(".jp-KuusiSettings-card").isVisible()); })());
      const tabs = await two.locator(".jp-KuusiSettings-card .jp-KuusiSecondaryMenu-tab").allInnerTexts();
      check("only pages that make sense here are there", tabs.map((t) => t.trim()).join() === "Views and order,Kuusi AI,Community,About", tabs.join());
      const room = await two.evaluate(() => { const w = (e) => e.getBoundingClientRect().width; return [w([...document.querySelectorAll(".jp-KuusiViewOrder-item")].find((e) => e.getClientRects().length)), innerWidth]; });
      check("the settings are readable in a narrow panel", room[0] > room[1] * 0.6, room.map(Math.round).join(" px of ") + " px");
      if (shots) await v.page.screenshot({ path: `${shots}/settings.png` });
      check("Book is off at first", !(await views(one)).includes("Book"), await views(one));
      await two.locator('.jp-KuusiSettings-card input[type="checkbox"][aria-label*="Book"]').click();
      await two.locator(".jp-Dialog button", { hasText: "Close" }).click();
      check("the first view opens by default", await two.locator(".jp-KuusiRenderViewSwitcher-button.is-active:visible").last().innerText() === "Article");
      check("a view turned on shows up", await until(async () => (await views(two)).includes("Book")), await views(two));
      await v.page.locator('.tab[data-resource-name="one.md"]').last().click();
      check("and in the other open panel", await until(async () => (await views(one))?.includes("Book")), await views(one));
      check("nothing asks the web for updates", online.length === 0, online.join());
      await v.page.waitForTimeout(1500);
    } finally { await v.close(); }
    const { dir } = v;
    await new Promise((r) => setTimeout(r, 1500));
    v = await launch({}, files, { profile: dir, extension: install("kuusi-1.0.1") });
    try {
      // VS Code opens the panels of last time again, on a slow machine after a while.
      const f = await v.kuusi(20000).catch(() => null) ?? (await openView(v, "one.md"));
      await f.waitForFunction(() => !document.getElementById("kuusi-loading"));
      check("settings outlive an update", await until(async () => (await views(f))?.includes("Book")), await views(f));
    } finally { await v.close(); }
    rmSync(versions, { recursive: true, force: true });
  },

  // A narrow column, as with the side bar open on a laptop.
  async narrow() {
    const v = await launch({}, {});
    try {
      const f = await openView(v, "slides-deck.md");
      const [bar, panel] = await f.evaluate(() => [[...document.querySelectorAll(".jp-KuusiRenderViewSwitcher")].filter((e) => e.getClientRects().length).at(-1)?.getBoundingClientRect().width ?? 0, innerWidth]);
      // With room to spare: fonts are wider on some systems.
      check("the view buttons stay in sight", bar > 0 && bar < panel - 80, `${Math.round(bar)} px in ${panel} px`);
      for (const [view, paper, room] of [["Slides", ".jp-KuusiMarkdownSlides-stage", ".jp-KuusiMarkdownSlidesViewer"], ["Article", ".jp-KuusiArticle-pageSheet", ".jp-KuusiArticle-paper"]]) {
        await viewButton(f, view).click({ delay: 80 });
        await v.page.waitForTimeout(2500);
        const box = (selector) => f.locator(`${selector}:visible`).first().boundingBox();
        const [p, r] = [await box(paper), await box(room)];
        if (shots) await v.page.screenshot({ path: `${shots}/narrow-${view}.png` });
        if (view === "Slides") {
          check("the Next button is not covered", await f.evaluate(() => { const b = [...document.querySelectorAll(".jp-KuusiMarkdownSlides-navBtn")].filter((e) => e.getClientRects().length)[1]; const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }));
        }
        check(`${view} fits a narrow panel`, p.x >= r.x - 1 && p.x + p.width <= r.x + r.width + 1, `${Math.round(p.width)} px in ${Math.round(r.width)} px`);
      }
    } finally { await v.close(); }
  },

  async ai() {
    const bin = fakeAgent();
    const log = join(bin, "log");
    const told = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []);
    const v = await launch({}, { "notes.md": "# Trees\n\nfirst\nsecond\n\n## End\n" }, {
      env: { PATH: bin + delimiter + process.env.PATH, KUUSI_FAKE_LOG: log },
    });
    const file = join(v.work, "chat.agent");
    const messages = (path = file) => {
      try {
        const { "conversation.json": json } = unzipSync(readFileSync(path));
        return JSON.parse(strFromU8(json)).messages.map(({ role, content }) => `${role}: ${content.text}`);
      } catch { return []; }
    };
    const chatFrame = (not) => chatIn(v, not);
    const say = (f, text) => sayTo(v, f, text);
    try {
      await v.open("notes.md");
      await v.page.locator(".monaco-editor .view-line", { hasText: "first" }).click();
      await v.run("Kuusi: New AI Chat");
      let f = await chatFrame();
      check("a new chat connects by itself", await connected(f));
      check("its buttons and the connection fit beside the editor", !(await f.locator(".jp-KuusiAi-document .jp-Toolbar-responsive-opener:visible").count()) && await f.locator(".jp-KuusiAi-connectBtn").isVisible());
      check("the agent works in the open folder", sameFolder(told()[0]?.[1] ?? "/", v.work), JSON.stringify(told()[0]));

      await say(f, "table please @notes.md");
      check("the answer arrives", await shown(f, "Oulu"));
      check("the file named with @ goes along", told().some(([what, prompt]) => what === "prompt" && prompt.some(({ uri }) => uri?.endsWith("/notes.md"))));
      if (shots) await v.page.screenshot({ path: `${shots}/ai.png` });

      await insertTable(f);
      const table = "| City | Trees |\n|---|---|\n| Oulu | 7 |";
      check("Insert puts a block after the paragraph with the cursor", await until(() => isDirty(v, "notes.md")));
      await v.page.locator(".monaco-editor .view-line", { hasText: "Oulu" }).click();
      // Back within a quarter of a second, VS Code would not notice the visit.
      await v.page.waitForTimeout(500);
      await v.page.keyboard.press(`${mod}+s`);
      const text = () => readFileSync(join(v.work, "notes.md"), "utf8").replace(/\r\n/g, "\n");
      check("the text around the block is kept", await until(() => text() === `# Trees\n\nfirst\nsecond\n\n${table}\n\n## End\n`), JSON.stringify(text()));

      await say(f, "ask first");
      const allow = f.locator(".jp-KuusiAi-permOption", { hasText: "Allow" }).first();
      await allow.waitFor({ timeout: 10000 });
      await allow.click();
      check("the agent hears what was allowed", await shown(f, "Chosen: yes"));

      await f.locator(".jp-KuusiAi-input").click();
      await v.page.keyboard.press(`${mod}+s`);
      check("Save writes the chat", await until(() => messages().length === 4), JSON.stringify(messages()));

      await say(f, "slow");
      await shown(f, "Counting");
      await v.page.keyboard.press(`${mod}+w`);
      check("closing in the middle of an answer keeps it", await until(() => messages().at(-1) === "assistant: Counting", 8000), JSON.stringify(messages()));

      await v.open("chat.agent");
      f = await chatFrame();
      check("an opened chat shows what was said", await shown(f, "Chosen: yes"));
      check("and goes on with the agent's memory", await connected(f) && told().some(([what]) => what === "load"));

      // Renamed while it is open and has news.
      await say(f, "before the rename");
      await shown(f, "You said: before the rename");
      await v.page.locator(".explorer-folders-view .monaco-list-row", { hasText: "chat.agent" }).first().click();
      await v.page.keyboard.press(process.platform === "darwin" ? "Enter" : "F2");
      const name = v.page.locator(".explorer-folders-view input").first();
      await name.fill("trees.agent");
      await name.press("Enter");
      const renamed = join(v.work, "trees.agent");
      check("a renamed chat has everything", await until(() => messages(renamed).at(-1) === "assistant: You said: before the rename"), JSON.stringify(messages(renamed)));
      f = await chatFrame(f);
      check("and goes on under the new name", await connected(f));
      await say(f, "last words");
      await shown(f, "You said: last words");
      await v.run("Developer: Reload Window");
      check("closing the window saves the chat", await until(() => messages(renamed).at(-1) === "assistant: You said: last words" && messages(renamed).length === 10, 10000), `${messages(renamed).length} messages`);
      check("the old file does not come back", !existsSync(file));
    } finally { if (shots) await v.page.screenshot({ path: `${shots}/ai-end.png` }); await v.close(); rmSync(bin, { recursive: true, force: true }); }
  },

  /** Where Insert goes when there is no text editor: a Kuusi view, a notebook. */
  async aiInsert() {
    const bin = fakeAgent();
    const notebook = JSON.stringify({ cells: [{ cell_type: "markdown", id: "a", metadata: {}, source: ["# One"] }, { cell_type: "markdown", id: "b", metadata: {}, source: ["# Two"] }], metadata: {}, nbformat: 4, nbformat_minor: 5 });
    const v = await launch({}, { "view.md": "# View\n\n## Last\n", "book.ipynb": notebook }, { env: { PATH: bin + delimiter + process.env.PATH } });
    try {
      const view = await openView(v, "view.md");
      await v.page.locator('.tab[data-resource-name="view.md"]').first().click();
      await v.page.keyboard.press(`${mod}+w`);
      await v.page.waitForTimeout(500);
      await view.locator(NODE).first().click();
      await v.page.waitForTimeout(500);
      await v.run("Kuusi: New AI Chat");
      const f = await chatIn(v);
      await connected(f);
      await sayTo(v, f, "table");
      await shown(f, "Oulu");
      await insertTable(f);
      check("Insert reaches a document that only Kuusi shows", await until(() => view.locator(NODE, { hasText: "Oulu" }).count().then(Boolean)));

      await v.open("book.ipynb");
      await v.page.locator(".notebookOverlay").first().waitFor({ timeout: 15000 });
      await v.page.waitForTimeout(1500);
      await v.page.locator('.tab[data-resource-name="chat.agent"]').first().click();
      await v.page.waitForTimeout(800);
      await insertTable(f);
      check("Insert puts a cell into a notebook", await until(() => isDirty(v, "book.ipynb")));
      await v.page.locator('.tab[data-resource-name="book.ipynb"]').first().click();
      await v.page.waitForTimeout(500);
      await v.page.keyboard.press(`${mod}+s`);
      const cells = () => JSON.parse(readFileSync(join(v.work, "book.ipynb"), "utf8")).cells.map(({ cell_type: type, source }) => `${type}: ${[source].flat().join("").slice(0, 8)}`);
      check("as Markdown, after the cell that was chosen", await until(() => cells().length === 3 && cells()[1] === "markdown: | City |"), JSON.stringify(cells()));
    } finally { if (shots) await v.page.screenshot({ path: `${shots}/ai-insert.png` }); await v.close(); rmSync(bin, { recursive: true, force: true }); }
  },

  async aiPages() {
    const bin = fakeAgent();
    const v = await launch({}, { "a.md": "# A\n" }, { env: { PATH: bin + delimiter + process.env.PATH } });
    const button = (f, name) => f.locator(`[data-jp-item-name="kuusi${name}"]`).first();
    try {
      await v.open("a.md");
      await v.run("Kuusi: New AI Chat");
      const f = await chatIn(v);
      await connected(f);
      await button(f, "Guide").click();
      const guide = f.locator(".jp-KuusiAi-agentGuide");
      await guide.waitFor({ timeout: 5000 });
      check("the agent guide speaks of VS Code", !/Jupyter/.test(await guide.evaluate((node) => node.textContent)));
      const page = await f.locator(".jp-KuusiAi-agentGuide-main").boundingBox();
      check("and is readable in a narrow panel", page.width > 280, `${Math.round(page.width)} px`);
      check("with nothing under the tabs", await f.evaluate(() => document.querySelector(".jp-KuusiAi-agentGuide-nav").getBoundingClientRect().top >= [...document.querySelectorAll(".lm-DockPanel-tabBar")].find((e) => e.getClientRects().length).getBoundingClientRect().bottom - 1));
      if (shots) await v.page.screenshot({ path: `${shots}/ai-guide.png` });
      await f.locator(".jp-KuusiAi-agentGuide-navItem", { hasText: "Codex" }).click();
      // Not a click on Run: that would install something here.
      check("its commands can be run", await f.locator(".jp-KuusiAi-agentGuide-run:visible").count() > 0);
      await f.evaluate(() => window.kuusiHostActions.ai.run("echo kuusi-$((40 + 2))"));
      check("in a terminal of VS Code", await until(() => v.page.locator(".terminal-tabs-entry, .terminal-wrapper, .single-terminal-tab").count().then(Boolean)));
      await f.locator(".lm-TabBar-tab", { hasText: "chat.agent" }).click();
      check("the way back to the chat", await f.locator(".jp-KuusiAi-input").isVisible());

      await f.evaluate(() => 0);
      if (!(await button(f, "Settings").isVisible())) await f.locator(".jp-Toolbar-responsive-opener:visible").first().click();
      await button(f, "Settings").click();
      const tab = f.locator(".jp-KuusiSettings-dialogBody .jp-KuusiSecondaryMenu-tab.is-active");
      await tab.waitFor({ timeout: 5000 });
      check("Settings opens on the AI page", /AI/.test(await tab.textContent()));
      if (shots) await v.page.screenshot({ path: `${shots}/ai-settings.png` });
      await f.locator(".jp-KuusiSettings-dialogBody .jp-KuusiSecondaryMenu-tab", { hasText: "About" }).click();
      check("About links to the website", await until(() => f.locator('.jp-KuusiSettings-dialogBody a[href="https://xianghancao.github.io/kuusi/"]').isVisible()));
      if (shots) await v.page.screenshot({ path: `${shots}/about.png` });
    } finally { await v.close(); rmSync(bin, { recursive: true, force: true }); }
  },

  async aiButton() {
    const bin = fakeAgent();
    const v = await launch({}, { "a.md": "# A\n\n## Bee\n" }, { env: { PATH: bin + delimiter + process.env.PATH } });
    try {
      const view = await openView(v, "a.md");
      await view.locator(NODE).first().click();
      await v.page.waitForTimeout(500);
      const button = v.page.locator('.editor-group-container.active .editor-actions [aria-label*="New AI Chat"]').first();
      check("a Kuusi panel has a button for a chat", await until(() => button.isVisible()));
      if (shots) await v.page.screenshot({ path: `${shots}/ai-button.png` });
      await button.click();
      check("it opens one", await connected(await chatIn(v)));
      const tabs = await v.page.locator(".editor-group-container .tab.active").evaluateAll((all) => all.map((tab) => tab.dataset.resourceName));
      check("beside the view, not over it", tabs.join() === "chat.agent,a.md" && await view.locator(NODE).first().isVisible(), tabs.join());
      if (shots) await v.page.screenshot({ path: `${shots}/ai-button-chat.png` });
    } finally { await v.close(); rmSync(bin, { recursive: true, force: true }); }
  },

  async aiRestricted() {
    const bin = fakeAgent();
    const log = join(bin, "log");
    const v = await launch({ "security.workspace.trust.enabled": true, "security.workspace.trust.startupPrompt": "never", "security.workspace.trust.banner": "never" },
      { "a.md": "# A\n" }, { env: { PATH: bin + delimiter + process.env.PATH, KUUSI_FAKE_LOG: log } });
    try {
      await v.run("Kuusi: New AI Chat");
      const f = await chatIn(v);
      check("an untrusted folder gets a reason", await shown(f, "Restricted Mode"));
      await v.page.waitForTimeout(1000);
      check("and no agent", !existsSync(log));
    } finally { await v.close(); rmSync(bin, { recursive: true, force: true }); }
  },

  async cost() {
    if (process.platform === "win32") return; // reads `ps`
    const big = Array.from({ length: 120 }, (_, i) => `## Section ${i}\n\nParagraph ${i} with **bold** and $x_${i}$.\n`).join("\n");
    const v = await launch({ "workbench.colorTheme": "Default Light Modern" }, { "big.md": `# Big\n\n${big}`, "two.md": "# Two\n\nx\n" });
    const root = v.app.process().pid;
    const memory = () => {
      const rows = execFileSync("ps", ["-axo", "pid=,ppid=,rss="]).toString().trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number));
      const tree = new Set([root]);
      for (let grown = true; grown;) { grown = false; for (const [p, pp] of rows) if (tree.has(pp) && !tree.has(p)) { tree.add(p); grown = true; } }
      return Math.round(rows.filter(([p]) => tree.has(p)).reduce((n, r) => n + r[2], 0) / 1024);
    };
    const timed = async (name) => {
      await v.open(name);
      await v.page.waitForTimeout(700);
      const seen = new Set(v.page.frames());
      await v.page.keyboard.press("F1");
      await v.page.locator(".quick-input-widget input").first().fill(">Kuusi: Open with Kuusi to the Side");
      await v.page.waitForTimeout(500);
      const t = Date.now(); await v.page.keyboard.press("Enter");
      let f;
      await until(async () => { for (const x of v.page.frames()) if (!seen.has(x) && (await x.evaluate((n) => Boolean(window.kuusiHost) && document.querySelectorAll(n).length > 0 && !document.getElementById("kuusi-loading"), ".jp-KuusiArticle-pageSheet").catch(() => false))) { f = x; return true; } return false; }, 40000);
      return [Date.now() - t, f];
    };
    try {
      await v.page.waitForTimeout(4000);
      const m0 = memory();
      const [first, f] = await timed("two.md");
      check("first open under 3 s", first < 3000, `${first} ms`);
      check("JupyterLab's loading animation never shows", await f.evaluate(() => !document.getElementById("jupyterlab-splash")));
      check("light theme follows", await until(() => f.evaluate(() => document.body.dataset.jpThemeLight === "true")));
      await v.page.waitForTimeout(3000);
      const m1 = memory();
      const [second] = await timed("big.md");
      check("second open under 3 s (121 headings)", second < 3000, `${second} ms`);
      await v.page.waitForTimeout(3000);
      console.log(`  memory of all VS Code processes: ${m0} MB before, ${m1} MB with one view, ${memory()} MB with two`);
      if (shots) await v.page.screenshot({ path: `${shots}/cost.png` });
    } finally { await v.close(); }
  },
};

setTimeout(() => { console.log("FAIL timed out"); process.exit(1); }, 100000).unref();
const wanted = process.argv.slice(2);
for (const name of wanted.length ? wanted : Object.keys(groups)) {
  try { await groups[name](); } catch (error) { failed++; console.log(`FAIL ${name}: ${String(error).slice(0, 400)}`); }
}
process.exit(failed ? 1 : 0);
