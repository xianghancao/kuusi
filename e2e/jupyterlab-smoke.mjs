/**
 * Smoke test: open the example notebook and switch through the views that are
 * on by default. `scripts/run-e2e-smoke.sh` starts the server; to test another
 * one (such as the JupyterLite demo) set KUUSI_E2E_LAB_URL to its lab page.
 */
import { chromium } from "playwright";

const baseUrl = process.env.KUUSI_E2E_URL ?? "http://127.0.0.1:18888";
const token = process.env.KUUSI_E2E_TOKEN ?? "kuusi-e2e-token";
const labUrl =
  process.env.KUUSI_E2E_LAB_URL ??
  `${baseUrl.replace(/\/$/, "")}/lab?token=${token}`;
const screenshotPath = process.env.KUUSI_E2E_SCREENSHOT;

// Button label in the view switcher → what the view shows once it has rendered.
const VIEWS = [
  ["Article", ".jp-KuusiNotebookArticle .jp-KuusiArticle-pageSheet"],
  ["Mind Map", ".jp-KuusiNotebookMindMap .jp-KuusiNotebookMindMap-cellNode"],
  ["Slides", ".jp-KuusiMarkdownSlidesViewer .jp-KuusiMarkdownSlides-slide"],
  ["Cards", ".jp-KuusiCardViewer .jp-KuusiCard-front"],
];

const failures = [];
const fail = (message) => {
  failures.push(message);
  console.error(`FAIL: ${message}`);
};

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1400, height: 850 } });
page.on("pageerror", (error) => fail(`Page error: ${error}`));

try {
  console.log(`Opening ${labUrl.replace(/token=[^&]*/, "token=…")}`);
  await page.goto(labUrl, { waitUntil: "domcontentloaded", timeout: 60000 });

  const example = page
    .locator(".jp-DirListing-item")
    .filter({ hasText: "example.ipynb" })
    .first();
  await example.waitFor({ state: "visible", timeout: 60000 });
  await example.dblclick();
  await page.waitForSelector(".jp-NotebookPanel", { timeout: 30000 });

  let opened = false;
  for (const [name, content] of VIEWS) {
    try {
      // The notebook has a switcher too. Opening a view narrows the notebook,
      // whose toolbar then hides its own: use the view's once there is one.
      await page
        .locator(`${opened ? ".jp-Document:not(.jp-NotebookPanel)" : ".jp-NotebookPanel"} .jp-KuusiRenderViewSwitcher-button:visible`)
        .filter({ hasText: name })
        .first()
        .click({ timeout: 15000 });
      opened = true;
      await page
        .locator(`${content}:visible`)
        .first()
        .waitFor({ state: "visible", timeout: 15000 });
      console.log(`PASS: ${name}`);
    } catch (error) {
      fail(`${name}: ${error instanceof Error ? error.message : error}`);
    }
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
} finally {
  if (failures.length > 0 && screenshotPath) {
    await page.screenshot({ path: screenshotPath }).catch(() => {});
  }
  await browser.close();
}

if (failures.length > 0) {
  console.error(`\nSmoke test failed (${failures.length} issue(s))`);
  process.exit(1);
}
