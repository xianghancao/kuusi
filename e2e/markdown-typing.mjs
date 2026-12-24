/**
 * Type into Markdown files at the speed of a person, with a view open beside
 * the source editor. The two are kept in step a moment after each change, so
 * only typing with pauses shows whether a sync drops letters.
 */
import { chromium } from "playwright";

const baseUrl = (process.env.KUUSI_E2E_URL ?? "http://127.0.0.1:18888").replace(/\/$/, "");
const token = process.env.KUUSI_E2E_TOKEN ?? "kuusi-e2e-token";
const TYPED = "## Chapter1 some words 第一章";
const PAUSES = [90, 160, 130, 240, 110, 300, 180, 140, 400, 120, 200, 270, 150];
const START = "# Test\n\n## Alpha\n\nbody\n";

const CASES = [
  ["map-editor.md", "Mind Map", "editor"],
  ["map-node.md", "Mind Map", ".jp-KuusiNotebookMindMap-cellNode"],
  ["cells-editor.md", "Cells", "editor"],
  ["cells-cell.md", "Cells", ".jp-Notebook .jp-Cell"],
];

const browser = await chromium.launch({ headless: true });
let failed = false;

const run = async ([file, view, where]) => {
  const context = await browser.newContext({ viewport: { width: 1500, height: 850 } });
  const page = await context.newPage();
  // A workspace of its own: these run at the same time.
  const name = file.replace(".md", "");
  await page.goto(`${baseUrl}/lab/workspaces/${name}/tree/${file}?token=${token}`);
  await page
    .locator(".jp-KuusiRenderViewSwitcher-button:visible")
    .filter({ hasText: view })
    .first()
    .click({ timeout: 60000 });
  await page
    .locator(`${view === "Cells" ? ".jp-KuusiCellsPanel .jp-Cell" : ".jp-KuusiNotebookMindMap-cellNode"}:visible`)
    .first()
    .waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);

  const editor = page.locator(".jp-FileEditor .cm-content").first();
  if (where === "editor") {
    await editor.click();
  } else {
    const cell = page.locator(`${where}:visible`).filter({ hasText: "Alpha" }).first();
    await cell.dblclick();
    await cell.locator(".cm-content").first().click();
  }
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("End");
  for (const [index, letter] of [...TYPED].entries()) {
    await page.keyboard.type(letter);
    await page.waitForTimeout(PAUSES[index % PAUSES.length]);
  }
  await page.keyboard.press("ControlOrMeta+s");
  await page.waitForTimeout(1500);

  const response = await page.request.get(`${baseUrl}/api/contents/${file}?token=${token}`);
  const { content } = await response.json();
  // A view adds or drops the line breaks at the end; the letters must all be there.
  const ok = content.trimEnd() === (START + TYPED).trimEnd() ||
    content.replace(/\n+/g, "\n").trimEnd() === (START + TYPED).replace(/\n+/g, "\n").trimEnd();
  failed ||= !ok;
  console.log(`${ok ? "PASS" : "FAIL"}: ${view}, typing in ${where === "editor" ? "the editor" : "the view"}${ok ? "" : ` — ${JSON.stringify(content)}`}`);
  await context.close();
};

await Promise.all(
  CASES.map((entry) =>
    run(entry).catch((error) => {
      failed = true;
      console.log(`FAIL: ${entry[0]}: ${String(error).slice(0, 300)}`);
    }),
  ),
);
await browser.close();
process.exit(failed ? 1 : 0);
