// Kuusi in VS Code. The view is JupyterLite with the Kuusi extension,
// loaded in a custom text editor. VS Code's TextDocument is the only copy of
// the text: the view sends edits to it, so dirty state, save and undo are
// VS Code's own.
const fs = require("node:fs");
const path = require("node:path");
const vscode = require("vscode");
const { ChatEditor, CHAT_VIEW_TYPE } = require("./chat.js");
const { splice, position, toLF } = require("./sync.js");
const { InsertTarget } = require("./target.js");

const VIEW_TYPE = "kuusi.markdown";
const BRIDGE = "kuusi-vscode-bridge";
const log = vscode.window.createOutputChannel("Kuusi");

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"))["jupyter-config-data"] ?? {};
  } catch {
    return {};
  }
};

/** What JupyterLite's config-utils.js does from window.location, which a webview does not have. */
const labConfig = (appDir, appUrl) => {
  const absolute = (config, base) =>
    Object.fromEntries(
      Object.entries(config).map(([key, value]) => [
        key,
        /Url$/.test(key) && typeof value === "string" && value.startsWith("./") &&
        key !== "licensesUrl" && key !== "themesUrl"
          ? base + value.slice(2)
          : value,
      ]),
    );
  const top = absolute(readJson(path.join(appDir, "jupyter-lite.json")), appUrl);
  const lab = absolute(readJson(path.join(appDir, "lab", "jupyter-lite.json")), `${appUrl}lab/`);
  return {
    ...top,
    ...lab,
    federated_extensions: [
      ...(top.federated_extensions ?? []),
      ...(lab.federated_extensions ?? []),
      { name: BRIDGE, extension: "./extension", load: "remoteEntry.js" },
    ],
    // JupyterLite names its storage after the page's address, which holds the
    // extension's version: every update would start with default settings.
    settingsStorageName: "Kuusi",
    settingsOverrides: {
      ...(top.settingsOverrides ?? {}),
      "jupyterlab-kuusi:default-openers": {
        ...(top.settingsOverrides?.["jupyterlab-kuusi:default-openers"] ?? {}),
        // A view takes the whole panel; VS Code has the source beside it.
        splitViewOnOpen: false,
      },
    },
    disabledExtensions: [
      ...(top.disabledExtensions ?? []),
      ...(lab.disabledExtensions ?? []),
      "@jupyterlite/services-extension:default-drive",
      "@jupyterlite/application-extension:service-worker-manager",
      "@jupyterlab/apputils-extension:announcements",
      // JupyterLab's own loading animation; the page shows the Kuusi tree.
      "@jupyterlab/apputils-extension:splash",
    ],
  };
};

/** The tree, in the colour of the text around it. */
const logo = (extensionUri) =>
  fs.readFileSync(path.join(extensionUri.fsPath, "logo.svg"), "utf8").replace(/ color="[^"]*"/, "");

const html = (webview, extensionUri, boot) => {
  const appDir = vscode.Uri.joinPath(extensionUri, "app");
  const url = (...parts) => webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, ...parts)).toString();
  const appUrl = `${url("app")}/`;
  const json = (value) => JSON.stringify(value).replace(/</g, "\\u003c");
  const nonce = require("node:crypto").randomBytes(16).toString("hex");
  const src = webview.cspSource;
  const csp = [
    "default-src 'none'",
    // JupyterLab compiles its settings validators at run time.
    `script-src 'nonce-${nonce}' ${src} 'unsafe-eval'`,
    `style-src ${src} 'unsafe-inline'`,
    `img-src ${src} https: data: blob:`,
    `font-src ${src} data:`,
    `connect-src ${src} data: blob:`,
    "worker-src blob:",
  ].join("; ");
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<base href="${appUrl}lab/">
<style>html, body { margin: 0; padding: 0; height: 100%; }
#kuusi-loading { position: fixed; inset: 0; display: grid; place-items: center; z-index: 99999;
  background: var(--vscode-editor-background); color: #2f5d3a; transition: opacity 120ms ease-out; }
.vscode-dark #kuusi-loading, .vscode-high-contrast:not(.vscode-high-contrast-light) #kuusi-loading { color: #9bc49a; }
#kuusi-loading.is-done { opacity: 0; pointer-events: none; }
#kuusi-loading svg { width: 56px; height: 56px; }</style>
<script id="jupyter-config-data" type="application/json">${json(labConfig(appDir.fsPath, appUrl))}</script>
<script nonce="${nonce}">window.kuusiHost = { api: acquireVsCodeApi(), boot: ${json(boot)} };</script>
<script nonce="${nonce}" src="${url("sync.js")}"></script>
</head><body class="jp-ThemedContainer" data-notebook="lab">
<div id="kuusi-loading" role="status" aria-label="Loading Kuusi">${logo(extensionUri)}</div>
<script nonce="${nonce}" src="${appUrl}build/lab/bundle.js" main="index"></script>
</body></html>`;
};

/** Load the page into a panel. It may read the extension and `folder`. */
const showPage = (extensionUri) => (panel, folder, boot) => {
  const { webview } = panel;
  webview.options = { enableScripts: true, localResourceRoots: [extensionUri, folder] };
  webview.html = html(webview, extensionUri, { ...boot, filesUrl: `${webview.asWebviewUri(folder)}/` });
};

class KuusiEditor {
  /** `use(document)` hears which document's view is the active one. */
  constructor(context, use) {
    this.context = context;
    this.use = use;
    /** Open panels, the one used last at the end. */
    this.panels = new Set();
    this.settingsWanted = false;
  }

  async openSettings() {
    const panel = [...this.panels].at(-1);
    if (panel) {
      panel.reveal();
      panel.webview.postMessage({ type: "openSettings" });
      return;
    }
    // The settings live in the view: open one for the Markdown file at hand.
    const document = vscode.window.activeTextEditor?.document;
    if (document?.languageId !== "markdown") {
      void vscode.window.showInformationMessage("Open a Markdown file first, then Kuusi: Open Settings.");
      return;
    }
    this.settingsWanted = true;
    await vscode.commands.executeCommand("kuusi.openToSide", document.uri);
  }

  async resolveCustomTextEditor(document, panel) {
    const opened = Date.now();
    const { webview } = panel;
    // Paths in the view are relative to the workspace folder, so that relative
    // images and links resolve; for a lone file, to its own folder.
    const folder = vscode.workspace.getWorkspaceFolder(document.uri)?.uri ??
      vscode.Uri.joinPath(document.uri, "..");
    const file = path.posix.relative(folder.path, document.uri.path);

    /** Text the view has. A document change that ends here is the view's own. */
    let known = toLF(document.getText());
    let queue = Promise.resolve();

    const inFolder = (relative) => {
      const target = vscode.Uri.joinPath(folder, relative);
      const inside = path.posix.relative(folder.path, target.path);
      if (inside === ".." || inside.startsWith("../")) throw new Error(`Outside the folder: ${relative}`);
      return target;
    };

    const applyEdit = async (text) => {
      const current = toLF(document.getText());
      known = text;
      const change = splice(current, text);
      if (!change) return;
      const from = position(current, change.start);
      const to = position(current, change.end);
      const edit = new vscode.WorkspaceEdit();
      edit.replace(
        document.uri,
        new vscode.Range(from.line, from.character, to.line, to.character),
        change.text,
      );
      if (!(await vscode.workspace.applyEdit(edit))) {
        known = toLF(document.getText());
        webview.postMessage({ type: "update", text: known });
        throw new Error("VS Code rejected the edit");
      }
    };

    const requests = {
      read: async ({ path: relative }) => {
        if (relative === file) {
          known = toLF(document.getText());
          return { text: known };
        }
        return { base64: Buffer.from(await vscode.workspace.fs.readFile(inFolder(relative))).toString("base64") };
      },
      save: async ({ filename, base64 }) => {
        const target = await vscode.window.showSaveDialog({
          defaultUri: vscode.Uri.joinPath(document.uri, "..", path.basename(filename)),
        });
        if (target) await vscode.workspace.fs.writeFile(target, Buffer.from(base64, "base64"));
        return { saved: Boolean(target) };
      },
      // Panels cannot print, so the browser does. Its Print dialog saves PDFs.
      print: async ({ title, html }) => {
        // A plain file: URI; the browser cannot open VS Code's own scheme.
        const dir = vscode.Uri.file(path.join(this.context.globalStorageUri.fsPath, "print"));
        await vscode.workspace.fs.createDirectory(dir);
        const name = title.replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0, 80) || "document";
        const page = vscode.Uri.joinPath(dir, `${name}.html`);
        const script = "<script>addEventListener('load',function(){document.fonts.ready.then(function(){setTimeout(print,150)})})</script>";
        await vscode.workspace.fs.writeFile(page, Buffer.from(html.replace(/<\/body>(?![\s\S]*<\/body>)/, `${script}</body>`)));
        if (!(await vscode.env.openExternal(page))) throw new Error("Could not open the browser");
        return {};
      },
      edit: ({ text, base }) => {
        // Edits are applied one at a time, each against the text it was made on.
        const run = queue.then(async () => {
          if (base !== known) {
            log.appendLine("edit was made on older text; the document wins");
            known = toLF(document.getText());
            webview.postMessage({ type: "update", text: known });
            return { stale: true };
          }
          await applyEdit(text);
          return {};
        });
        queue = run.catch(() => {});
        return run;
      },
    };

    this.panels.add(panel);
    this.use(document);
    const subscriptions = [
      panel.onDidChangeViewState(() => {
        if (!panel.active) return;
        this.panels.delete(panel);
        this.panels.add(panel);
        this.use(document);
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (event.document.uri.toString() !== document.uri.toString() || !event.contentChanges.length) return;
        const text = toLF(document.getText());
        if (text === known) return;
        known = text;
        webview.postMessage({ type: "update", text });
      }),
      webview.onDidReceiveMessage(async (message) => {
        if (message.type === "ready") {
          log.appendLine(`ready after ${Date.now() - opened} ms: ${file}`);
          if (this.settingsWanted) {
            this.settingsWanted = false;
            webview.postMessage({ type: "openSettings" });
          }
        } else if (message.type === "settingsChanged") {
          for (const other of this.panels) if (other !== panel) other.webview.postMessage(message);
        } else if (message.type === "log") {
          log.appendLine(message.text);
        } else if (requests[message.type]) {
          try {
            webview.postMessage({ type: "reply", id: message.id, value: await requests[message.type](message) });
          } catch (error) {
            webview.postMessage({ type: "reply", id: message.id, error: String(error?.message ?? error) });
          }
        }
      }),
    ];
    panel.onDidDispose(() => {
      this.panels.delete(panel);
      subscriptions.forEach((s) => s.dispose());
    });

    showPage(this.context.extensionUri)(panel, folder, { file });
  }
}

let chats;

exports.activate = (context) => {
  const target = new InsertTarget();
  const editor = new KuusiEditor(context, (document) => target.use(document));
  chats = new ChatEditor({ showPage: showPage(context.extensionUri), target, log });
  context.subscriptions.push(
    log,
    vscode.window.registerCustomEditorProvider(VIEW_TYPE, editor, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    target,
    vscode.window.registerCustomEditorProvider(CHAT_VIEW_TYPE, chats, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    // A chat saves into its file when it closes. That has to be over before the
    // file moves, or the chat would bring the old one back.
    vscode.workspace.onWillRenameFiles((event) =>
      event.waitUntil(chats.release(event.files.map(({ oldUri }) => oldUri)))),
    vscode.workspace.onWillDeleteFiles((event) => event.waitUntil(chats.release(event.files))),
    vscode.commands.registerCommand("kuusi.newChat", () => {
      const beside = target.document?.uri;
      // Next to where the user is, without covering it: in a new column beside a
      // lone one, otherwise in the neighbour, as three are too narrow to read.
      const { all, activeTabGroup } = vscode.window.tabGroups;
      const here = activeTabGroup.viewColumn;
      return chats.newChat(beside,
        all.length === 1 ? vscode.ViewColumn.Beside : here < all.length ? here + 1 : here - 1);
    }),
    vscode.commands.registerCommand("kuusi.openSettings", () => editor.openSettings()),
    vscode.commands.registerCommand("kuusi.openToSide", (uri) => {
      const target = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (target) return vscode.commands.executeCommand("vscode.openWith", target, VIEW_TYPE, vscode.ViewColumn.Beside);
    }),
  );
};

/** VS Code waits for this when it closes: chats are saved, agents stopped. */
exports.deactivate = () => chats?.closeAll();
