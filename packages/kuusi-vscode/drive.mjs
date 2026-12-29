// Start the installed VS Code with its own profile and the spike loaded.
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { _electron } from "playwright";

export const here = dirname(fileURLToPath(import.meta.url));
const VSCODE = process.env.KUUSI_VSCODE ?? "/Applications/Visual Studio Code.app/Contents/MacOS/Code";
const SANDBOX = process.platform === "linux" ? ["--no-sandbox"] : [];

export const launch = async (settings = {}, files = {}, { profile, extension = here, env: extra = {} } = {}) => {
  const dir = profile ?? mkdtempSync(join(tmpdir(), "kvs-"));
  const work = join(dir, "work");
  mkdirSync(join(dir, "user", "User"), { recursive: true });
  mkdirSync(join(work, "assets"), { recursive: true });
  cpSync(join(here, "../../examples/slides-deck.md"), join(work, "slides-deck.md"));
  cpSync(join(here, "../../docs/assets/kuusi-logo.svg"), join(work, "assets/kuusi-logo.svg"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(work, name), text);
  writeFileSync(join(dir, "user", "User", "settings.json"), JSON.stringify({
    "security.workspace.trust.enabled": false, "workbench.startupEditor": "none",
    "telemetry.telemetryLevel": "off", "update.mode": "none", "extensions.autoUpdate": false,
    "chat.disableAIFeatures": true, "files.autoSave": "off", "files.hotExit": "off",
    "window.dialogStyle": "custom",
    // Leaves room for two editors in the small window of a CI machine.
    "workbench.secondarySideBar.defaultVisibility": "hidden", ...settings,
  }));
  const env = { ...process.env, ...extra };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({
    executablePath: VSCODE, env, timeout: 40000,
    args: [work, `--user-data-dir=${join(dir, "user")}`, `--extensions-dir=${join(dir, "ext")}`,
      ...(extension ? [`--extensionDevelopmentPath=${extension}`] : []), "--skip-welcome", "--force-disable-user-env", "--skip-release-notes", "--disable-gpu-sandbox", ...SANDBOX],
  });
  const page = await app.firstWindow();
  await page.waitForSelector(".monaco-workbench", { timeout: 30000 });
  // The size of a CI machine's screen, so that a check means the same anywhere.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1024, 720));
  const run = async (command) => {
    await page.keyboard.press("F1");
    const box = page.locator(".quick-input-widget input").first();
    await box.waitFor();
    await box.fill(`>${command}`);
    await page.locator(".quick-input-list .monaco-list-row").first().waitFor();
    await page.waitForTimeout(250);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
  };
  const open = async (name) => {
    await page.locator(".explorer-folders-view .monaco-list-row", { hasText: name }).first().dblclick();
    await page.locator(`.tab[data-resource-name="${name}"]`).first().waitFor();
    await page.waitForTimeout(500);
  };
  /** The frame with the Kuusi page, once it has rendered. */
  const kuusi = async (timeout = 40000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      for (const frame of page.frames()) {
        if (await frame.evaluate(() => Boolean(window.kuusiHost)).catch(() => false)) return frame;
      }
      await page.waitForTimeout(50);
    }
    throw new Error("no Kuusi frame");
  };
  // Not app.close(): that waits for an answer about unsaved files.
  const close = () => app.evaluate(({ app: electron }) => electron.exit(0)).catch(() => {});
  return { app, page, dir, work, run, open, kuusi, close };
};
